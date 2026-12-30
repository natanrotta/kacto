import { periods, type Period } from "../hooks/useAuthLandscape";
import horizon from "@/assets/marketplace/horizon.svg";
import sun from "@/assets/auth/sun.svg";
import moon from "@/assets/auth/moon.svg";
import "./AuthLandscape.css";

interface Props {
  paused: boolean;
  period: Period;
}

export function AuthLandscape({ paused, period }: Props) {
  const night = period === "night";
  const scene = night
    ? "entry-dark"
    : period === "dusk"
      ? "entry-dusk"
      : "entry-light";
  return (
    <div
      aria-hidden
      className="auth-landscape"
      data-paused={paused}
      data-period={period}
    >
      {periods.map(({ id }) => (
        <div
          key={id}
          className="auth-sky"
          data-period={id}
          data-active={period === id}
        />
      ))}
      <img className="auth-sun" alt="" src={night ? moon : sun} />
      <svg
        className="auth-clouds"
        viewBox="0 0 1440 800"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      >
        <g>
          <path d="M-198 231h130m12 0h11m-163-10q19-29 46-24c14-41 83-41 93-1q29-9 44 25H-153M780 101h112m12 0h14m-115-9q12-21 32-17c13-31 58-28 69-2q19-5 32 19h-73" />
        </g>
        <g>
          <path d="M870 380h126m-154 0h18m8-10q13-18 31-15c14-33 66-32 78-3q24-6 37 18h-75m360-132h102m6 0h20m-165-11q16-21 40-19c12-37 79-44 96-2q32-6 44 21h-119" />
        </g>
      </svg>
      <svg
        className="auth-flight"
        viewBox="0 0 680 164"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          className="auth-trail"
          d="M-18 134C106 32 204 164 310 92S300 8 319 71Q350 167 563 73"
          strokeDasharray="5 7"
          strokeWidth="1.6"
        />
        <g className="auth-plane" strokeWidth="2">
          <path d="M536 54 645 13 607 88 582 66 565 80 562 61Z" fill="white" />
          <path d="M562 61 645 13 578 62 565 80Z" fill="currentColor" />
          <path
            d="m565 80 13-18 4 4-17 14Z"
            fill="var(--chakra-colors-bg-nav-dot)"
          />
          <path d="M578 62 645 13 607 88Z" fill="white" />
          <path
            d="m586 62 18 17m-11-15 9 9m-53-19 10 3m55 14 15-32"
            strokeWidth="1.1"
          />
        </g>
      </svg>
      <img className="auth-terrain" src={`${horizon}#${scene}`} alt="" />
    </div>
  );
}
