import React from "react";
import { createRoot } from "react-dom/client";
import "@cloudscape-design/global-styles/index-base.css";
import "./fonts.css";
import "./app.css";
import { applyTheme } from "@cloudscape-design/components/theming";
import { applyDensity, Density } from "@cloudscape-design/global-styles";
import App from "./App";

applyDensity(Density.Compact);

// 2026 AWS Console "one theme" palette (matching bedrock-compare.awskr.net & whats-new.awskr.net)
const N = {
  50: "#fcfcfc",
  100: "#f9f9f9",
  150: "#f8f8f7",
  200: "#f3f3f1",
  250: "#eeedeb",
  300: "#e3e1de",
  350: "#cbc9c3",
  400: "#bab7b0",
  450: "#aca9a2",
  500: "#949088",
  550: "#868279",
  600: "#6f6b63",
  650: "#4c4942",
  700: "#3e3b35",
  750: "#2f2d28",
  800: "#262420",
  850: "#201e1b",
  900: "#1b1a17",
  950: "#161512",
  1000: "#100f0d",
};
const B = {
  50: "#f5f7ff",
  100: "#dbe4ff",
  200: "#c2d1ff",
  300: "#94afff",
  400: "#7598ff",
  500: "#5c7fff",
  600: "#295eff",
  700: "#003efa",
  800: "#0033cc",
  900: "#001a99",
  1000: "#000833",
};
// re:Invent 2026 보라 강조색(흰 배경 대비 약 7:1, 다크 배경 대비 약 8:1)
const P = {
  text: "#5b2fd6",
  textDark: "#b49cff",
  badgeBg: "#ece5ff",
  badgeBgDark: "rgba(124, 77, 255, .22)",
};
const ld = (light: string, dark: string) => ({ light, dark });

applyTheme({
  theme: {
    tokens: {
      fontFamilyBase:
        '"Ember Modern Text UI", "Freesentation", "Noto Sans KR", -apple-system, system-ui, "Apple SD Gothic Neo", sans-serif',
      colorBackgroundLayoutMain: ld(N[100], "#100f0d"),
      colorBackgroundContainerContent: ld("#ffffff", "#161512"),
      colorBackgroundContainerHeader: ld("#ffffff", "#161512"),
      colorBackgroundInputDefault: ld("#ffffff", "#100f0d"),
      colorBackgroundDropdownItemDefault: ld("#ffffff", "#262420"),
      colorBackgroundDropdownItemHover: ld(N[200], "#1b1a17"),
      colorBackgroundDropdownItemSelected: ld(B[50], "#100f0d"),
      colorBackgroundCellShaded: ld(N[150], "#1b1a17"),
      colorBackgroundItemSelected: ld(B[50], "#100f0d"),
      colorBackgroundPopover: ld("#ffffff", "#262420"),
      colorBorderPopover: ld(N[350], "#6f6b63"),
      colorBorderDividerDefault: ld(N[300], "#2f2d28"),
      colorBorderDividerSecondary: ld(N[250], "#262420"),
      colorBorderContainerTop: ld("transparent", "transparent"),
      colorBorderInputDefault: ld(N[500], "#6f6b63"),
      colorBorderDropdownContainer: ld(N[400], "#6f6b63"),
      colorTextBodyDefault: ld(N[850], "#bab7b0"),
      colorTextBodySecondary: ld(N[600], "#aca9a2"),
      colorTextHeadingDefault: ld(N[950], "#eeedeb"),
      colorTextHeadingSecondary: ld(N[600], "#aca9a2"),
      colorTextFormLabel: ld(N[850], "#cbc9c3"),
      colorTextFormSecondary: ld(N[600], "#aca9a2"),
      colorTextLabel: ld(N[600], "#949088"),
      colorTextGroupLabel: ld(N[600], "#cbc9c3"),
      colorTextCounter: ld(N[600], "#aca9a2"),
      colorTextInputPlaceholder: ld(N[600], "#aca9a2"),
      colorTextStatusInactive: ld(N[600], "#aca9a2"),
      colorTextTopNavigationTitle: ld(N[950], "#f9f9f9"),
      colorBackgroundButtonPrimaryDefault: ld(N[800], "#e3e1de"),
      colorBackgroundButtonPrimaryHover: ld(N[700], "#f3f3f1"),
      colorBackgroundButtonPrimaryActive: ld(N[700], "#f3f3f1"),
      colorBorderButtonPrimaryDefault: ld(N[800], "#e3e1de"),
      colorBorderButtonPrimaryHover: ld(N[700], "#f3f3f1"),
      colorTextButtonPrimaryDefault: ld(N[100], "#161512"),
      colorBackgroundButtonNormalDefault: ld(N[100], "#201e1b"),
      colorBackgroundButtonNormalHover: ld(N[150], "#262420"),
      colorBorderButtonNormalDefault: ld(N[500], "#6f6b63"),
      colorBorderButtonNormalHover: ld(N[600], "#949088"),
      colorTextButtonNormalDefault: ld(N[700], "#cbc9c3"),
      colorTextButtonNormalHover: ld(N[850], "#eeedeb"),
      colorBackgroundSegmentWrapper: ld(N[100], "#161512"),
      colorBackgroundSegmentDefault: ld("transparent", "transparent"),
      colorBackgroundSegmentHover: ld("#ffffff", N[850]),
      colorBackgroundSegmentActive: ld(N[800], "#e3e1de"),
      colorTextSegmentActive: ld(N[100], "#161512"),
      colorTextSegmentDefault: ld(N[700], "#e3e1de"),
      colorTextAccent: ld(B[600], "#7598ff"),
      colorTextInteractiveActive: ld(B[600], "#94afff"),
      colorTextLinkDefault: ld(N[850], "#cbc9c3"),
      colorTextLinkHover: ld(B[600], "#7598ff"),
      colorTextLinkInfoDefault: ld(N[850], "#cbc9c3"),
      colorBackgroundControlChecked: ld(B[600], "#5c7fff"),
      colorBorderItemFocused: ld(B[600], "#5c7fff"),
      colorBorderItemSelected: ld(B[600], "#5c7fff"),
      colorTextStatusSuccess: ld("#00802f", "#aeffa8"),
      // 날짜 줄·"예정" 상태·파란 배지는 타이틀바(re:Invent 썸네일 보라)와 맞춘 보라를 쓴다. app.css의 #5b2fd6 / #b49cff와 같은 값.
      colorTextStatusInfo: ld(P.text, P.textDark),
      colorTextStatusWarning: ld("#855900", "#fced69"),
      colorTextStatusError: ld("#db0000", "#ff7a7a"),
      colorBackgroundBadgeGrey: ld(N[250], "#3e3b35"),
      colorTextBadgeGrey: ld(N[850], "#e3e1de"),
      colorBackgroundBadgeBlue: ld(P.badgeBg, P.badgeBgDark),
      colorTextBadgeBlue: ld(P.text, P.textDark),
      colorBackgroundBadgeGreen: ld("#d9f7de", "rgba(43, 181, 52, .2)"),
      colorTextBadgeGreen: ld("#00802f", "#aeffa8"),
      fontWeightHeadingXl: "500",
      fontWeightHeadingL: "500",
      fontWeightHeadingM: "500",
      fontWeightHeadingS: "500",
      letterSpacingHeadingXl: "-0.02em",
      letterSpacingHeadingL: "-0.015em",
      letterSpacingHeadingM: "-0.01em",
      fontWeightButton: "500",
      fontWeightFormLabel: "600",
      fontSizeHeadingXl: "24px",
      lineHeightHeadingXl: "30px",
      lineHeightBodyM: "22px",
      fontSizeBodyS: "13px",
      lineHeightBodyS: "18px",
      spaceFieldVertical: "4px",
      borderRadiusContainer: "4px",
      borderRadiusInput: "4px",
      borderRadiusButton: "4px",
      borderRadiusDropdown: "4px",
      borderRadiusPopover: "4px",
      borderRadiusItem: "4px",
      borderRadiusBadge: "4px",
      borderRadiusAlert: "2px",
    },
    contexts: {
      "top-navigation": {
        tokens: {
          colorBackgroundContainerContent: ld("#ffffff", "#100f0d"),
          colorTextTopNavigationTitle: ld(N[950], N[100]),
        },
      },
    },
  },
});

window.addEventListener("vite:preloadError", () => {
  if (sessionStorage.getItem("chunk-reload")) return;
  sessionStorage.setItem("chunk-reload", "1");
  window.location.reload();
});

window.addEventListener("load", () =>
  setTimeout(() => sessionStorage.removeItem("chunk-reload"), 5000)
);

createRoot(document.getElementById("root")!).render(<App />);
