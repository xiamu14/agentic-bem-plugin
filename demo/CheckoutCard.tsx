import React from 'react';
import { formatPrice } from './utils';

export interface CheckoutCardProps {
  semanticBlock?: string;
  title?: string;
  total: number;
  onSubmit: () => void;
  onCancel?: () => void;
}

export const CheckoutCard: React.FC<CheckoutCardProps> = ({
  semanticBlock = 'checkout-card',
  title = 'Order Summary',
  total,
  onSubmit,
  onCancel,
}) => {
  return (
    <section className={`demo-bem__${semanticBlock}`}>
      <header className={`demo-bem__${semanticBlock}__header`}>
        <h2 className={`demo-bem__${semanticBlock}__title`}>{title}</h2>
      </header>
      <div className={`demo-bem__${semanticBlock}__summary`}>
        <span className={`demo-bem__${semanticBlock}__total-label`}>Total</span>
        <span className={`demo-bem__${semanticBlock}__total-price`}>
          {formatPrice(total)}
        </span>
      </div>
      <footer className={`demo-bem__${semanticBlock}__actions`}>
        <button
          type="button"
          className={`demo-bem__${semanticBlock}__cancel`}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className={`demo-bem__${semanticBlock}__submit`}
          onClick={onSubmit}
        >
          Submit
        </button>
      </footer>
    </section>
  );
};
