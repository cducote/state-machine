/**
 * Chat Log Panel - User chat history and text input
 *
 * Left panel in production view showing:
 * - User's message history with timestamps
 * - Text input box for custom utterances
 * - Auto-scroll to latest message
 * - Motion animations for new messages
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { ChatMessage } from '../../machine/types';

interface ChatLogPanelProps {
  userChatHistory: ChatMessage[];
  onSubmitMessage: (text: string) => void;
}

export function ChatLogPanel({ userChatHistory, onSubmitMessage }: ChatLogPanelProps) {
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [userChatHistory]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputText.trim()) {
      onSubmitMessage(inputText.trim());
      setInputText('');
    }
  };

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="chat-log-panel">
      <div className="chat-header">
        <h3>Your Messages</h3>
      </div>

      <div className="chat-messages" ref={chatContainerRef}>
        {userChatHistory.length === 0 ? (
          <div className="empty-state">
            <p>No messages yet.</p>
            <p className="hint">Type a message below or use voice input.</p>
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {userChatHistory.map((message, index) => (
              <motion.div
                key={`${message.timestamp}-${index}`}
                className="chat-message user-message"
                initial={{ opacity: 0, x: -20, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ duration: 0.3, ease: 'easeOut' }}
                layout
              >
                <div className="message-content">{message.text}</div>
                <div className="message-timestamp">{formatTime(message.timestamp)}</div>
              </motion.div>
            ))}
            <div ref={messagesEndRef} />
          </AnimatePresence>
        )}
      </div>

      <form className="chat-input-form" onSubmit={handleSubmit}>
        <input
          type="text"
          className="chat-input"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Type a message..."
          autoComplete="off"
        />
        <button type="submit" className="chat-submit-btn" disabled={!inputText.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
