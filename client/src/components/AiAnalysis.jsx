import { PRIORITIES } from '../constants.js'

// Картка результату AI-аналізу завдання
export default function AiAnalysis({ a, currentPriority, onApplyPriority, onToggleStep, compact }) {
  return (
    <div className={`ai-card ${compact ? 'compact' : ''}`}>
      {!compact && (
        <div className="ai-card-head">
          <span>✨ AI-аналіз</span>
          <small className="muted">{a.model}</small>
        </div>
      )}
      {!compact && <p className="ai-summary">{a.summary}</p>}
      {!compact && (
        <div className="ai-facts">
          <div>
            <span className="muted">Складність</span>
            <span className="dots" aria-label={`${a.difficulty} з 5`}>
              {[1, 2, 3, 4, 5].map((i) => (
                <i key={i} className={i <= a.difficulty ? 'on' : ''} />
              ))}
            </span>
          </div>
          <div>
            <span className="muted">Оцінка часу</span>
            <b>≈ {a.estimatedHours} год</b>
          </div>
          <div>
            <span className="muted">Рекомендований пріоритет</span>
            <b style={{ color: PRIORITIES[a.suggestedPriority].color }}>{PRIORITIES[a.suggestedPriority].label}</b>
            {onApplyPriority && currentPriority !== a.suggestedPriority && (
              <button type="button" className="link" onClick={() => onApplyPriority(a.suggestedPriority)}>застосувати</button>
            )}
          </div>
        </div>
      )}
      <ol className="ai-steps">
        {a.steps.map((s, i) => {
          const text = typeof s === 'string' ? s : s.text
          const done = typeof s === 'string' ? false : s.done
          return (
            <li key={i} className={done ? 'done' : ''}>
              {onToggleStep ? (
                <label>
                  <input type="checkbox" checked={done} onChange={() => onToggleStep(i, !done)} /> {text}
                </label>
              ) : (
                text
              )}
            </li>
          )
        })}
      </ol>
      {!compact && a.keywords?.length > 0 && (
        <div className="ai-keywords">
          {a.keywords.map((k) => (
            <span key={k} className="chip static">#{k}</span>
          ))}
        </div>
      )}
      {!compact && a.risks && <p className="ai-risk">⚠ {a.risks}</p>}
    </div>
  )
}
