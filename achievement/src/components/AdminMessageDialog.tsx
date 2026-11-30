import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useMessages } from "@/hooks/useMessages";
import { useAuth } from "@/hooks/useAuth";
import { Send, Loader2 } from "lucide-react";

interface AdminMessageDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetUserId: string;
  targetUserName: string;
}

export const AdminMessageDialog = ({
  open,
  onOpenChange,
  targetUserId,
  targetUserName,
}: AdminMessageDialogProps) => {
  const { user } = useAuth();
  const { messages, isLoading, sendMessage, markAsRead } = useMessages(targetUserId);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && targetUserId) {
      markAsRead.mutate(targetUserId);
    }
  }, [open, targetUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    sendMessage.mutate({ receiverId: targetUserId, content: trimmed });
    setText("");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md flex flex-col max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>محادثة مع {targetUserName}</DialogTitle>
          <DialogDescription>أرسل تنبيه أو رسالة للمستخدم</DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-[200px] max-h-[400px] border rounded-lg p-3 overflow-y-auto" ref={scrollRef}>
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : messages.length === 0 ? (
            <p className="text-center text-muted-foreground text-sm py-8">
              لا توجد رسائل بعد. أرسل أول رسالة!
            </p>
          ) : (
            <div className="space-y-2">
              {messages.map((msg) => {
                const mine = msg.sender_id === user?.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex ${mine ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${
                        mine
                          ? "bg-primary text-primary-foreground"
                          : "bg-sky-100 text-sky-950 border border-sky-200 dark:bg-sky-900/40 dark:text-sky-50 dark:border-sky-800"
                      }`}
                    >
                      <p
                        className={`text-[10px] font-semibold mb-0.5 ${
                          mine ? "text-primary-foreground/80" : "text-sky-700 dark:text-sky-300"
                        }`}
                      >
                        {mine ? "الإدارة (أنت)" : targetUserName}
                      </p>
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                      <p className={`text-[10px] mt-1 ${
                        mine ? "text-primary-foreground/70" : "text-sky-700/70 dark:text-sky-300/70"
                      }`}>
                        {new Date(msg.created_at).toLocaleTimeString("ar", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="اكتب رسالة..."
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            className="flex-1"
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!text.trim() || sendMessage.isPending}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
