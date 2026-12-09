{% if prefix_name %}{% set p = prefix_name | trim | lower %}{% endif %}
# agentic-bem Rule (BEM-Flat, Non-Style-Bind)

Add a bem class name to every new or modified structural and interactive element so the rendered DOM tree unambiguously identifies each element and its semantic ownership.

1. **Flat Two-Level Syntax (No Infinite Chaining)**:
{% if p %}
   - Prefix every semantic class with `{{ p }}__` so production builds can strip all semantic classes safely.
   - Use lowercase kebab-case with strict two-level BEM hierarchy after the prefix:
     - Semantic root (Block): `{{ p }}__<block>`
     - Descendant (Element): `{{ p }}__<block>__<element>`
   - NEVER chain beyond one element level (max two `__` separators total; forbidden: `{{ p }}__checkout__footer__actions__submit`, correct: `{{ p }}__checkout__submit`).
{% else %}
   - Use lowercase kebab-case with strict two-level BEM hierarchy only:
     - Semantic root (Block): `<block>`
     - Descendant (Element): `<block>__<element>`
   - NEVER chain beyond one element level (max one `__` separator total; forbidden: `checkout__footer__actions__submit`, correct: `checkout__submit`).
{% endif %}

2. **Scope Reset at Component Boundaries**:
   - Start a new Block at each independent domain section or reusable component root instead of inheriting the outer block's prefix indefinitely.
{% if p %}
   - Example: inside `{{ p }}__checkout-page`, start `{{ p }}__payment-form` → `{{ p }}__payment-form__card-input`, `{{ p }}__payment-form__submit`.
{% else %}
   - Example: inside `checkout-page`, start `payment-form` → `payment-form__card-input`, `payment-form__submit`.
{% endif %}

3. **Component Abstraction & Reuse**:
   - Do NOT hardcode a generic block name (e.g., `modal`, `card`) inside a reusable component rendered in multiple contexts.
{% if p %}
   - Accept a `semanticBlock` prop from the caller (e.g., `billing-modal` vs `profile-modal`) and derive classes as `{{ p }}__${semanticBlock}` and `{{ p }}__${semanticBlock}__header`.
{% else %}
   - Accept a `semanticBlock` prop from the caller (e.g., `billing-modal` vs `profile-modal`) and derive classes as `${semanticBlock}` and `${semanticBlock}__header`.
{% endif %}

4. **Uniqueness**:
{% if p %}
   - Every semantic class must be unique within the rendered page tree; for repeated list items, use a semantic role (e.g., `{{ p }}__order-list__item`) without dynamic IDs.
{% else %}
   - Every semantic class must be unique within the rendered page tree; for repeated list items, use a semantic role (e.g., `order-list__item`) without dynamic IDs.
{% endif %}

5. **Non-Style-Bind & Placement**:
   - NEVER reference these semantic classes in CSS, SCSS, Tailwind, or CSS-in-JS selectors.
   - Place the semantic class first in `className` (JSX/TSX) or `class` (HTML), separated from style classes, without altering existing styles.
