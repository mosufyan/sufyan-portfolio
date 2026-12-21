import { Fragment, type ReactNode } from 'react';

/**
 * Render a translated template that contains a `{name}` slot filled by a React element
 * (e.g. `<CiscoName />`, which shortens on phones). Other placeholders must already be filled.
 */
export function withNode(template: string, name: string, node: ReactNode): ReactNode {
  const parts = template.split(`{${name}}`);
  return parts.map((part, i) => (
    <Fragment key={i}>
      {i > 0 && node}
      {part}
    </Fragment>
  ));
}
