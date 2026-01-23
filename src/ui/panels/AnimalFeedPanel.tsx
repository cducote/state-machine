/**
 * Animal Feed Panel - Animal's response history
 *
 * Right panel in production view showing:
 * - Animal's spoken responses with timestamps
 * - Latest messages at bottom
 * - Auto-scroll to latest
 * - Clean, minimal feed design
 */

import { useEffect, useRef } from 'react';
import type { ChatMessage } from '../../machine/types';

interface AnimalFeedPanelProps {
  animalChatHistory: ChatMessage[];
}

export function AnimalFeedPanel({ animalChatHistory }: AnimalFeedPanelProps) {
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
    <div className="animal-feed-panel">
      <div className="feed-header">
        <h3>Animal Says</h3>
      </div>

      <div className="feed-messages" ref={feedContainerRef}>
        {animalChatHistory.length === 0 ? (
          <div className="empty-state">
            <p>Waiting for Animal to speak...</p>
          </div>
        ) : (
          <>
            {animalChatHistory.map((message, index) => (
              <div key={`${message.timestamp}-${index}`} className="feed-message">
                <div className="message-content">{message.text}</div>
                <div className="message-timestamp">{formatTime(message.timestamp)}</div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>
    </div>
  );
}
