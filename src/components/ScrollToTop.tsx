"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

interface Props {
  /** Pixel threshold before the button appears. Default 240. */
  threshold?: number;
  /** Where to scroll. Default window. Pass a ref to scroll a custom container. */
  target?: () => HTMLElement | Window | null;
}

export default function ScrollToTop({ threshold = 240, target }: Props) {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  const getTarget = useCallback(() => {
    if (target) return target();
    if (typeof window === "undefined") return null;
    return window;
  }, [target]);

  useEffect(() => {
    const t = getTarget();
    if (!t) return;

    const onScroll = () => {
      const y =
        t === window
          ? window.scrollY
          : (t as HTMLElement).scrollTop;
      setVisible(y > threshold);
    };
    onScroll();
    (t as any).addEventListener("scroll", onScroll, { passive: true });
    return () => (t as any).removeEventListener("scroll", onScroll);
  }, [getTarget, threshold, pathname]);

  const scrollUp = useCallback(() => {
    const t = getTarget();
    if (!t) return;
    if (t === window) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      (t as HTMLElement).scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [getTarget]);

  return (
    <button
      type="button"
      onClick={scrollUp}
      aria-label="Scroll to top"
      title="Scroll to top"
      className={`scroll-top-fab ${visible ? "visible" : ""}`}
    >
      <i className="fa-solid fa-arrow-up text-sm"></i>
    </button>
  );
}
