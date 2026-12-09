# MY CONNECT — UI/UX Pro Max Design System

Generated via `.agents/skills/ui-ux-pro-max/` for **OK BOZ MY CONNECT** (Enterprise B2B SaaS Telecalling ERP & CRM).

## 1. Visual Direction & Theme
- **Mode:** Strictly **Light Mode** (bright, crisp white/slate surfaces; no dark-mode default).
- **Style:** Subtle Glassmorphism on sticky top telephony bar and floating softphone drawer (`backdrop-blur-md bg-white/85 border border-slate-200/80`).
- **Typography:** `Plus Jakarta Sans` (Google Fonts) for headings, UI labels, and tabular-nums KPIs.

## 2. Color Tokens
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--color-primary` | `#2563EB` | Primary actions, active nav, links, focus rings |
| `--color-on-primary` | `#FFFFFF` | Text on primary buttons |
| `--color-secondary` | `#3B82F6` | Secondary highlights & chart series |
| `--color-accent` | `#EA580C` | High-priority CTAs, demo badges |
| `--color-background` | `#F8FAFC` | App canvas background |
| `--color-foreground` | `#1E293B` | Primary body text |
| `--color-card` | `#FFFFFF` | Card, table, modal surfaces |
| `--color-muted` | `#E9EFF8` | Subtle pill/badge backgrounds |
| `--color-muted-foreground` | `#475569` | Secondary labels & table headers |
| `--color-border` | `#E2E8F0` | Hairline borders & dividers |
| `--color-destructive` | `#DC2626` | Errors, Lost status, Decline/End Call |

## 3. Chart Palette
- Series 1 (Primary): `#2563EB`
- Series 2 (Converted / Success): `#10B981`
- Series 3 (Follow-Up / Accent): `#EA580C`
- Series 4 (Inbound / Info): `#6366F1`
- Series 5 (Neutral): `#64748B`

## 4. Anti-Patterns to Avoid
- No dark-mode default.
- No emojis as UI icons (use `lucide-react` SVGs exclusively).
- No excessive animations; respect `prefers-reduced-motion`.
- Minimum 4.5:1 text contrast on all light surfaces and buttons.
- Visible keyboard focus rings (`focus:ring-2 focus:ring-blue-600`).
