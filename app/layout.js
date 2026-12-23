import "./globals.css";

export const metadata = {
  title: "AdGen Studio | Campaign workspace",
  description: "Create, edit and export a motion ad from a brand brief in your browser.",
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
