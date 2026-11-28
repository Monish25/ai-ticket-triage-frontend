import { useEffect } from "react";

export const APP_NAME = "NIT Calicut Help Desk";

// Names the browser tab after the screen (WCAG 2.4.2), for example "Review queue | NIT Calicut Help Desk".
export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${APP_NAME}` : APP_NAME;
  }, [title]);
}
