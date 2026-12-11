# DESIGN.md - UI/UX Specifications (Google Labs Std)

## Centralized Design Tokens
- Primary Brand Color: <e.g. #0055FF> (use CSS variable `--color-primary`)
- Background Surface: <e.g. #FFFFFF> / <e.g. #121212> (native Dark Mode support)

## Consolidated Component Catalog
### [Component Name]
- Location: <e.g. /src/components/ui/Button.tsx>
- Allowed variants: <e.g. primary, secondary, danger>
- Constraints: <e.g. Must always include the aria-label property if the content is an icon>

## Global State Management
Every async data view must implement the <SkeletonLoader /> component during the fetching phase, mapping errors through the global Error Boundary <e.g. /src/components/errors/GlobalBoundary.tsx>.
