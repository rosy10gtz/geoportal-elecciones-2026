import "./globals.css";
import "leaflet/dist/leaflet.css";

export const metadata = {
  title: "Elecciones Seccionales 2026 · Geoportal de resultados",
  description:
    "Mapa interactivo de alcaldes y prefectos de Ecuador: ganadores por cantón y provincia, participación, actas y organizaciones políticas.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f172a",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
