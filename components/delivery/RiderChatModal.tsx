"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, RefreshCw, Send } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { getRiderChat, sendRiderMessage } from "@/lib/api/services/delivery";
import type {
	RiderChatResponse,
	SendRiderMessageRequest,
} from "@/lib/api/types/delivery.types";
import { useToast } from "@/lib/context/ToastContext";
import { getRelativeTime } from "@/lib/utils/date";
import { mergeRiderMessages } from "@/lib/utils/delivery";
import { getErrorMessage } from "@/lib/utils/errors";

/** There is no push for rider messages, so the open chat polls. */
const CHAT_POLL_MS = 5_000;
const MAX_LENGTH = 800;

interface RiderChatModalProps {
	isOpen: boolean;
	onClose: () => void;
	orderId: string;
}

export function RiderChatModal({ isOpen, onClose, orderId }: RiderChatModalProps) {
	const { toast } = useToast();
	const queryClient = useQueryClient();
	const [text, setText] = useState("");
	const listEndRef = useRef<HTMLDivElement>(null);
	// Kept after a failed send, so a retry reuses its id and can't arrive twice.
	const failedSendRef = useRef<SendRiderMessageRequest | null>(null);

	const queryKey = ["rider-chat", orderId];
	const { data, error, isLoading, refetch } = useQuery({
		queryKey,
		queryFn: async (): Promise<RiderChatResponse> => {
			const latest = await getRiderChat(orderId);
			const previous = queryClient.getQueryData<RiderChatResponse>(queryKey);
			return {
				...latest,
				messages: mergeRiderMessages(previous?.messages ?? [], latest.messages),
			};
		},
		enabled: isOpen,
		staleTime: 0,
		refetchInterval: CHAT_POLL_MS,
	});

	const messages = data?.messages ?? [];
	const canSend = data?.canSend ?? false;
	const lastMessageId = messages[messages.length - 1]?.id;

	useEffect(() => {
		if (isOpen) listEndRef.current?.scrollIntoView({ block: "nearest" });
	}, [isOpen, lastMessageId]);

	const sendMutation = useMutation({
		mutationFn: (request: SendRiderMessageRequest) =>
			sendRiderMessage(orderId, request),
		onSuccess: () => {
			failedSendRef.current = null;
			setText("");
			queryClient.invalidateQueries({ queryKey });
		},
		onError: (err, request) => {
			failedSendRef.current = request;
			toast("Message Not Sent", getErrorMessage(err), "error");
		},
	});

	const trimmed = text.trim();
	const handleSend = () => {
		if (!trimmed || !canSend || sendMutation.isPending) return;
		const failed = failedSendRef.current;
		sendMutation.mutate({
			text: trimmed,
			clientMessageId:
				failed?.text === trimmed ? failed.clientMessageId : crypto.randomUUID(),
		});
	};

	return (
		<Modal
			isOpen={isOpen}
			onClose={onClose}
			title="Message the rider"
			subtitle="About collecting this order"
			icon={MessageSquare}
			size="lg"
		>
			<div className="space-y-5">
				<div
					className="h-72 overflow-y-auto premium-scrollbar space-y-3 pr-1"
					aria-live="polite"
				>
					{isLoading ? (
						<div className="space-y-3 animate-pulse">
							<div className="h-10 w-2/3 bg-gray-50 rounded" />
							<div className="h-10 w-1/2 bg-gray-50 rounded ml-auto" />
						</div>
					) : error && !data ? (
						<div className="h-full flex flex-col items-center justify-center gap-3 text-center">
							<p className="text-sm font-bold text-red-500">
								{getErrorMessage(error)}
							</p>
							<Button variant="outline" size="sm" onClick={() => refetch()}>
								<RefreshCw size={14} />
								Try again
							</Button>
						</div>
					) : messages.length === 0 ? (
						<p className="h-full flex items-center justify-center text-sm font-medium text-gray-500 text-center">
							No messages yet. Tell the rider how to find you, such as
							&ldquo;Blue door, second floor&rdquo;.
						</p>
					) : (
						messages.map((message) => {
							const isMine = message.from === "seller";
							return (
								<div
									key={message.id}
									className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
								>
									<p
										className={`max-w-[80%] px-4 py-2.5 rounded text-sm font-medium whitespace-pre-wrap wrap-break-word ${
											isMine ? "bg-black text-white" : "bg-gray-100 text-black"
										}`}
									>
										{message.text}
									</p>
									<span className="text-[11px] font-medium text-gray-500 mt-1">
										{isMine ? "You" : "Rider"} ·{" "}
										{getRelativeTime(message.createdAt)}
										{isMine && message.readByRider && " · Read"}
									</span>
								</div>
							);
						})
					)}
					<div ref={listEndRef} />
				</div>

				{data && !canSend && (
					<p className="text-xs font-medium text-gray-500">
						You can send messages while a rider is assigned to this delivery.
					</p>
				)}

				<div className="flex items-end gap-3">
					<textarea
						value={text}
						onChange={(e) => setText(e.target.value)}
						onKeyDown={(e: React.KeyboardEvent) => {
							if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
								e.preventDefault();
								handleSend();
							}
						}}
						disabled={!canSend}
						maxLength={MAX_LENGTH}
						rows={2}
						aria-label="Message to the rider"
						placeholder="Type a message"
						className="flex-1 min-w-0 resize-none bg-gray-50 border border-gray-200 rounded px-4 py-3 text-sm font-medium text-black outline-none focus:border-gold disabled:opacity-50"
					/>
					<Button
						size="sm"
						onClick={handleSend}
						loading={sendMutation.isPending}
						disabled={!canSend || !trimmed}
					>
						<Send size={14} />
						Send
					</Button>
				</div>
			</div>
		</Modal>
	);
}
