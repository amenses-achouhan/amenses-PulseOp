import './global.css';
import { Providers } from './lib/providers';

export const metadata = {
  title: 'PulseOps',
  description: 'PulseOps workspace authentication',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
