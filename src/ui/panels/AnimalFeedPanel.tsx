/**
 * Animal Feed Panel - Animal's response history
 *
 * Right panel in production view showing:
 * - Animal's spoken responses with timestamps
 * - Latest messages at bottom
 * - Auto-scroll to latest
 * - State-aware styling that reflects current machine state
 * - Motion animations for new messages
 */

import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { ChatMessage } from '../../machine/types';

interface AnimalFeedPanelProps {
  animalChatHistory: ChatMessage[];
  machineState?: string;
  isSpeaking?: boolean;
}

export function AnimalFeedPanel({ animalChatHistory, machineState, isSpeaking }: AnimalFeedPanelProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const feedContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [animalChatHistory]);

  const formatTime = (timestamp: number) => {
    return new Date(timestamp).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="animal-feed-panel" data-state={machineState}>
      <motion.div
        className="feed-header"
        animate={{
          borderBottomColor: isSpeaking ? 'var(--current-state-color)' : 'var(--border-subtle)',
        }}
        transition={{ duration: 0.3 }}
      >
        <h3>
          {isSpeaking && (
            <motion.span
              className="speaking-dot"
              animate={{ scale: [1, 1.2, 1], opacity: [1, 0.7, 1] }}
              transition={{ duration: 0.8, repeat: Infinity }}
            >
              ◉
            </motion.span>
          )}
          Animal Says
        </h3>
      </motion.div>

      <div className="feed-messages" ref={feedContainerRef}>
        {animalChatHistory.length === 0 ? (
          <div className="empty-state">
            <p>Waiting for Animal to speak...</p>
          </div>
        ) : (
          <AnimatePresence mode="popLayout">
            {animalChatHistory.map((message, index) => (
              <motion.div
                key={`${message.timestamp}-${index}`}
                className="feed-message"
                initial={{ opacity: 0, x: 20, scale: 0.95 }}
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
    </div>
  );
}
