import type { ReactNode } from 'react';
import './layout.sass';

export const Layout = ({ children }: { children: ReactNode }) => (
  <main className="page">{children}</main>
);
