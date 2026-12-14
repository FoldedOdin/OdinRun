import { styleText } from "node:util";

type StyleFormat =
  | "bold"
  | "red"
  | "green"
  | "yellow"
  | "blue"
  | "magenta"
  | "cyan"
  | "white"
  | "gray";

function applyStyle(formats: StyleFormat | StyleFormat[], text: string): string {
  return styleText(formats, text);
}

type StylerFn = (text: string) => string;

interface BoldStyler extends StylerFn {
  cyan: StylerFn;
  green: StylerFn;
  yellow: StylerFn;
  red: StylerFn;
  blue: StylerFn;
  magenta: StylerFn;
  white: StylerFn;
  gray: StylerFn;
}

const boldFn: BoldStyler = Object.assign(
  (text: string) => applyStyle("bold", text),
  {
    cyan: (text: string) => applyStyle(["bold", "cyan"], text),
    green: (text: string) => applyStyle(["bold", "green"], text),
    yellow: (text: string) => applyStyle(["bold", "yellow"], text),
    red: (text: string) => applyStyle(["bold", "red"], text),
    blue: (text: string) => applyStyle(["bold", "blue"], text),
    magenta: (text: string) => applyStyle(["bold", "magenta"], text),
    white: (text: string) => applyStyle(["bold", "white"], text),
    gray: (text: string) => applyStyle(["bold", "gray"], text),
  },
);

export const style = {
  bold: boldFn,
  red: (text: string) => applyStyle("red", text),
  green: (text: string) => applyStyle("green", text),
  yellow: (text: string) => applyStyle("yellow", text),
  blue: (text: string) => applyStyle("blue", text),
  magenta: (text: string) => applyStyle("magenta", text),
  cyan: (text: string) => applyStyle("cyan", text),
  white: (text: string) => applyStyle("white", text),
  gray: (text: string) => applyStyle("gray", text),
};
