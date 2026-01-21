/**
 * Animal Says Panel - Displays what Animal is "saying"
 */

interface AnimalSaysPanelProps {
  line: string;
}

export function AnimalSaysPanel({ line }: AnimalSaysPanelProps) {
  return (
    <section className="panel animal-says">
      <h2>🐾 Animal Says</h2>
      <div className="animal-speech">
        {line ? (
          <p className="speech-bubble">{line}</p>
        ) : (
          <p className="speech-empty">(Animal is quiet)</p>
        )}
      </div>
    </section>
  );
}
