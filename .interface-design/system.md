# AnimalAI Design System

Extracted from existing codebase. This file loads automatically in Claude Code sessions to maintain UI consistency.

---

## Direction

**Aesthetic**: Technical/Engineering Documentation
**Mood**: Dark terminal interface with accent color coding
**Typography**: Monospace throughout (SF Mono, Consolas)

---

## Spacing Scale

Base unit: **4px**

| Token | Value | Use |
|-------|-------|-----|
| `xs` | 4px | Tight gaps, small padding |
| `sm` | 8px | Button gaps, inline spacing |
| `md` | 12px | Panel internal spacing |
| `lg` | 16px | Panel padding, section gaps |
| `xl` | 24px | Column gaps, major sections |
| `xxl` | 32px | Page-level spacing |

**Pattern**: Use `rem` units (0.25rem = 4px at 16px base)

---

## Border Radius

| Token | Value | Use |
|-------|-------|-----|
| `sm` | 3px | Buttons, small interactive elements |
| `md` | 4px | Panels, cards |
| `lg` | 8px | Columns, major containers |
| `xl` | 10px | Special elements (mic button) |

---

## Depth Strategy

**Primary**: Borders (not shadows)

- Structure defined by `1px solid` borders
- Border colors convey hierarchy: `#1a1a1a` → `#333` → `#444`
- Shadows reserved for focus/active states only (e.g., mic button glow)

```css
/* Standard panel */
border: 1px solid #333;

/* Active/focus state - rare */
box-shadow: 0 0 20px rgba(74, 222, 128, 0.4);
```

---

## Color System

### Backgrounds (Dark Theme)

| Token | Hex | Use |
|-------|-----|-----|
| `bg-deep` | `#0a0a0a` | Deepest containers |
| `bg-base` | `#0d0d0d` | Side columns |
| `bg-panel` | `#111` | Panels |
| `bg-card` | `#1a1a1a` | Cards, buttons |
| `bg-hover` | `#252525` | Hover states |

### Borders

| Token | Hex | Use |
|-------|-----|-----|
| `border-subtle` | `#151515` | Log entry dividers |
| `border-default` | `#1a1a1a` | Column borders |
| `border-panel` | `#333` | Panel borders |
| `border-hover` | `#444` | Interactive hover |
| `border-active` | `#555` | Active states |

### Accent Colors (Semantic)

| Token | Hex | Category |
|-------|-----|----------|
| `green` | `#4ade80` | Wake, success, active, primary action |
| `blue` | `#60a5fa` | Session, info, logs |
| `amber` | `#fbbf24` | Request, warning, input |
| `purple` | `#c084fc` | Selection, audition, progress |
| `red` | `#f87171` | Error, stop, unclear |
| `cyan` | `#22d3ee` | Feedback actions |
| `orange` | `#f97316` | Control buttons |
| `violet` | `#a78bfa` | Replay actions |

### Text

| Token | Hex | Use |
|-------|-----|-----|
| `text-primary` | `#fff` | Headlines, important |
| `text-secondary` | `#ccc` | Body text |
| `text-muted` | `#888` | Labels |
| `text-subtle` | `#666` | Hints, timestamps |
| `text-disabled` | `#444` | Disabled states |

---

## Typography

### Font Stack

```css
font-family: 'SF Mono', 'Consolas', 'Monaco', 'Menlo', monospace;
```

### Scale

| Token | Size | Use |
|-------|------|-----|
| `xs` | 11px / 0.65rem | Hints, timestamps |
| `sm` | 12px / 0.75rem | Buttons, labels |
| `base` | 14px / 0.875rem | Body text |
| `md` | 16px / 1rem | Panel padding reference |
| `lg` | 18px / 1.125rem | Section headers |
| `xl` | 24px / 1.5rem | Page title |

### Styles

- **Headers**: Uppercase, `letter-spacing: 0.05em`, border-bottom
- **Labels**: Uppercase, `letter-spacing: 0.1em`, muted color
- **Body**: Normal case, secondary color

---

## Component Patterns

### Button

```css
.button {
  padding: 0.4rem 0.6rem;      /* 6px 10px */
  font-size: 0.75rem;          /* 12px */
  font-family: inherit;
  border: 1px solid <accent>;
  border-radius: 3px;
  background: #1a1a1a;
  color: <accent>;
  cursor: pointer;
  transition: all 0.15s;
}

.button:hover {
  background: rgba(<accent>, 0.1);
  border-color: <accent-lighter>;
}

.button:active {
  transform: scale(0.98);
}
```

**Variants**: Defined by border/text color matching semantic accent

### Panel

```css
.panel {
  background: #111;
  border: 1px solid #333;
  border-radius: 4px;
  padding: 1rem;              /* 16px */
}

.panel h2 {
  margin: 0 0 0.75rem;
  font-size: 0.9rem;
  color: #888;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px solid #222;
  padding-bottom: 0.5rem;
}
```

### Card (Candidate/Log Entry)

```css
.card {
  display: flex;
  gap: 0.75rem;
  padding: 0.5rem;
  background: #1a1a1a;
  border: 1px solid #333;
  border-radius: 4px;
  transition: all 0.2s;
}

.card.active {
  border-color: #c084fc;
  background: rgba(192, 132, 252, 0.1);
}

.card.selected {
  border-color: #4ade80;
  background: rgba(74, 222, 128, 0.1);
}
```

### Column Header

```css
.column-header {
  padding: 0.75rem 1rem;
  background: linear-gradient(180deg, #151515, #111);
  border-bottom: 1px solid #222;
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #666;
}
```

### Input

```css
.input {
  padding: 0.4rem 0.6rem;
  font-size: 0.75rem;
  font-family: inherit;
  border: 1px solid <accent>;
  border-radius: 3px;
  background: #1a1a1a;
  color: <accent>;
  outline: none;
}

.input:focus {
  background: #252525;
  border-color: <accent-lighter>;
}

.input::placeholder {
  color: rgba(<accent>, 0.5);
}
```

### Progress Bar

```css
.progress-bar {
  height: 6px;
  background: #222;
  border-radius: 3px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: #c084fc;
  transition: width 0.1s;
}
```

---

## Layout

### 3-Column Grid

```css
.main-grid {
  display: grid;
  grid-template-columns: 320px 1fr 320px;
  gap: 1.5rem;
  height: calc(100vh - 100px);
}
```

### Responsive Breakpoints

| Breakpoint | Behavior |
|------------|----------|
| `> 1400px` | Full 3-column |
| `1100-1400px` | Narrower side columns (280px) |
| `768-1100px` | 2-column, log spans full width |
| `< 768px` | Single column stack |

---

## Animations

### Transitions

- **Default**: `all 0.15s` (buttons, interactive)
- **Cards**: `all 0.2s` (state changes)
- **Progress**: `width 0.1s` (smooth updates)

### Keyframes

```css
/* Listening pulse */
@keyframes glow {
  0%, 100% { box-shadow: 0 0 15px rgba(74, 222, 128, 0.3); }
  50% { box-shadow: 0 0 30px rgba(74, 222, 128, 0.6); }
}

/* Mic ring pulse */
@keyframes pulse {
  0% { r: 6; opacity: 1; }
  100% { r: 14; opacity: 0; }
}
```

---

## Conventions

1. **Borders over shadows** - Define structure with borders, not elevation
2. **Color coding** - Each action category has a dedicated accent color
3. **Monospace everywhere** - Reinforces technical/terminal aesthetic
4. **Uppercase labels** - Headers and category labels are uppercase
5. **Consistent padding** - Panels use 1rem, buttons use 0.4rem 0.6rem
6. **State via border color** - Active/selected states change border + subtle bg tint
