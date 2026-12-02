export default function manifest() {
  return {
    name: "MaxPay Collections",
    short_name: "MaxPay",
    description: "MaxPay billing and customer collections.",
    start_url: "/users-collections",
    scope: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0284c7",
    icons: [
      {
        src: "/maxpay-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any maskable",
      },
    ],
  };
}
