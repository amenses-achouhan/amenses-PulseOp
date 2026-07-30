import './global.css';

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
      <body>{children}</body>
    </html>
  );
}
