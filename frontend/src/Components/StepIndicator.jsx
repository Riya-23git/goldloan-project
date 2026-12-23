import React from "react";
import "../Styles/StepIndicator.css";

/**
 * Horizontal wizard progress.
 *
 * Previously the circles and the labels were rendered as two separate parallel
 * lists that relied on their heights lining up — which broke as soon as the
 * layout changed direction. Each step is now a single unit containing its own
 * number and label, so they can never drift apart.
 */
function StepIndicator({ currentStep, totalSteps, steps }) {
  const labels = Array.isArray(steps) ? steps : [];
  const count = totalSteps || labels.length;

  return (
    <div className="ds-stepper" role="list" aria-label="Progress">
      {Array.from({ length: count }).map((_, i) => {
        const done = currentStep > i;
        const active = currentStep === i;
        return (
          <React.Fragment key={i}>
            <div
              role="listitem"
              aria-current={active ? "step" : undefined}
              className={`ds-step ${done ? "is-done" : ""} ${active ? "is-active" : ""}`}
            >
              <span className="ds-step-num" aria-hidden="true">
                
                {done ? "✓" : i + 1}
              </span>
              <span className="ds-step-label">{labels[i] || `Step ${i + 1}`}</span>
            </div>
            {i < count - 1 && <span className="ds-step-line" aria-hidden="true" />}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export default StepIndicator;
