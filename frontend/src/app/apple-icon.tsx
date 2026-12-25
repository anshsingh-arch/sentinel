import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0C0907",
          borderRadius: "36px",
        }}
      >
        <svg
          width="132"
          height="132"
          viewBox="0 0 32 32"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4 3l8 7h8l8-7-2 14-10 13L6 17zM6 17l7-1 3 7 3-7 7 1M12 10l4 6 4-6M14 26h4"
            fill="none"
            stroke="#C3D45C"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}
