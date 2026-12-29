"use client";

import * as Schema from "effect/Schema";
import { m } from "motion/react";
import {
  Accordion,
  AccordionItem,
  AccordionContent,
  AccordionTrigger,
} from "@/shared/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/shared/ui/alert";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CircleDotIcon,
  TrophyIcon,
  UserRoundIcon,
  UsersIcon,
  CrosshairIcon,
  UserIcon,
  RefreshCwIcon,
  HandIcon,
  BanIcon,
  SparklesIcon,
  Settings2Icon,
  CopyIcon,
  CheckIcon,
  LinkIcon,
  PlayIcon,
} from "lucide-react";
import { createElement, type ElementType, type ReactNode, type SyntheticEvent } from "react";

import { callEngine } from "@/game/logic/wasm-module";
import { Avatar, AvatarBadge, AvatarFallback } from "@/shared/ui/avatar";
import { Card, CardContent } from "@/shared/ui/card";
import { Badge } from "@/shared/ui/badge";
import { getPlayerColor } from "@/shared/lib/player-colors";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { Skeleton } from "@/shared/ui/skeleton";
import { useViewMessages, type Lookup as Translate } from "./_generated/messages";

interface ViewNode {
  tag: string;
  body: string;
  props?: Readonly<Record<string, string>>;
  children?: readonly ViewNode[];
}

const Node: Schema.Codec<ViewNode> = Schema.Struct({
  tag: Schema.String,
  body: Schema.String,
  props: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  children: Schema.optionalKey(Schema.Array(Schema.suspend((): Schema.Codec<ViewNode> => Node))),
});
const decode = Schema.decodeUnknownSync(Schema.Struct({ tree: Schema.Struct({ root: Node }) }));
const elements: Record<string, ElementType> = {
  Card,
  CardContent,
  table: "table",
  thead: "thead",
  tbody: "tbody",
  tr: "tr",
  th: "th",
  td: "td",
  Avatar,
  AvatarFallback,
  AvatarBadge,
  Badge,
  aside: "aside",
  h3: "h3",
  section: "section",
  select: "select",
  option: "option",
  dl: "dl",
  dt: "dt",
  dd: "dd",
  output: "output",
  motionForm: m.form,
  Accordion,
  AccordionItem,
  AccordionContent,
  AccordionTrigger,
  Alert,
  AlertTitle,
  AlertDescription,
  Settings2Icon,
  CopyIcon,
  CheckIcon,
  LinkIcon,
  PlayIcon,
  div: "div",
  span: "span",
  h1: "h1",
  h2: "h2",
  p: "p",
  main: "main",
  label: "label",
  form: "form",
  Button,
  Input,
  RadioGroup,
  RadioGroupItem,
  AlertCircleIcon,
  AlertTriangleIcon,
  CircleDotIcon,
  TrophyIcon,
  UserRoundIcon,
  UsersIcon,
  CrosshairIcon,
  UserIcon,
  RefreshCwIcon,
  HandIcon,
  BanIcon,
  SparklesIcon,
  Skeleton,
  motion: m.div,
  svg: "svg",
  path: "path",
  rect: "rect",
  circle: "circle",
  defs: "defs",
  linearGradient: "linearGradient",
  stop: "stop",
  text: "text",
};

export type Bindings = {
  dispatch?: (event: string, value: string) => void;
  selection?: Record<string, { value: string[]; onValueChange: (value: string[]) => void }>;
  slots?: Record<string, (data: string) => ReactNode>;
  click?: Record<string, (value: string) => void>;
  change?: Record<string, (value: string) => void>;
  submit?: Record<string, () => void>;
};

function content(node: ViewNode, translate: Translate): string {
  if (node.tag === "#") return node.body;
  if (node.tag !== "@") throw new Error("Expected a message or literal text");
  const args = { ...node.props };
  for (const param of node.children ?? [])
    args[param.body] = content(param.children?.[0] ?? param, translate);
  if (!Object.hasOwn(translate, node.body)) throw new Error(`Unknown view message ${node.body}`);
  return translate[node.body](args);
}

const attributes = new Set([
  "key",
  "variant",
  "size",
  "type",
  "value",
  "id",
  "htmlFor",
  "radius",
  "aria-hidden",
  "data-session-ready",
  "aria-live",
  "aria-invalid",
  "aria-describedby",
  "data-testid",
  "data-slot",
  "data-status",
  "role",
  "fill",
  "stroke",
  "viewBox",
  "d",
  "fillOpacity",
  "strokeWidth",
  "strokeLinejoin",
  "strokeLinecap",
  "x",
  "y",
  "width",
  "height",
  "rx",
  "cx",
  "cy",
  "r",
  "x2",
  "y2",
  "offset",
  "stopColor",
  "textAnchor",
  "fontSize",
  "fontWeight",
  "fontFamily",
]);
const styles = new Set([
  "borderStyle",
  "borderWidth",
  "borderColor",
  "background",
  "backgroundColor",
  "color",
  "WebkitTextStroke",
  "paintOrder",
  "transform",
]);
const spring = { type: "spring", stiffness: 300, damping: 20 };
const motions: Record<string, object> = {
  list: {
    initial: "hidden",
    animate: "show",
    variants: {
      hidden: { opacity: 0 },
      show: { opacity: 1, transition: { staggerChildren: 0.06 } },
    },
  },
  item: {
    variants: {
      hidden: { opacity: 0, y: 10 },
      show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 120, damping: 20 } },
    },
  },
  tap: { whileTap: { scale: 0.97 }, transition: spring },
  hover: { whileHover: { scale: 1.04, y: -2 }, transition: spring },
  hoverSmall: { whileHover: { scale: 1.03, y: -1 }, transition: spring },
};

function property(
  key: string,
  value: string,
  props: Record<string, unknown>,
  bindings: Bindings,
  data: string,
) {
  if (attributes.has(key)) {
    props[key] = value;
    return;
  }
  if (styles.has(key)) {
    props.style = { ...(typeof props.style === "object" ? props.style : {}), [key]: value };
    return;
  }
  switch (key) {
    case "data":
      return;
    case "motion":
      Object.assign(props, motions[value]);
      return;

    case "disabled":
    case "readOnly":
      props[key] = value === "true";
      return;
    case "colorToken":
      props.className = getPlayerColor(value).swatchClass;
      return;
    case "tabIndex":
      props[key] = Number(value);
      return;
    case "swatch": {
      const color = getPlayerColor(value);
      props.className = color.swatchClass;
      props["aria-label"] = color.label;
      return;
    }
    default:
      eventProperty(key, value, props, bindings, data);
  }
}

function eventProperty(
  key: string,
  value: string,
  props: Record<string, unknown>,
  bindings: Bindings,
  data: string,
) {
  switch (key) {
    case "selection":
      Object.assign(props, bindings.selection?.[value]);
      return;
    case "action":
      props.action = bindings.submit?.[value];
      return;
    case "activate":
      props.onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          bindings.click?.[value](data);
        }
      };
      props.onClick = () => bindings.click?.[value](data);
      return;
    case "click":
      props.onClick = () =>
        bindings.dispatch ? bindings.dispatch(value, data) : bindings.click?.[value](data);
      return;
    case "submit":
      props.onSubmit = (event: SyntheticEvent) => {
        event.preventDefault();
        bindings.submit?.[value]();
      };
      return;
    case "choose":
      props.onValueChange = bindings.change?.[value];
      return;
    case "change":
      props.onChange = (event: SyntheticEvent<HTMLInputElement>) =>
        bindings.dispatch
          ? bindings.dispatch(value, event.currentTarget.value)
          : bindings.change?.[value](event.currentTarget.value);
      return;
    default:
      throw new Error(`Unexpected view property ${key}`);
  }
}

function draw(node: ViewNode, translate: Translate, bindings: Bindings): ReactNode {
  const { tag, body } = node;
  if (tag === "slot") return bindings.slots?.[body](node.props?.data ?? "");
  if (tag === "-") return null;
  if (tag === "@" || tag === "#") return content(node, translate);
  return drawElement(node, translate, bindings);
}
function drawElement(
  { tag, body, props: attrs = {}, children = [] }: ViewNode,
  translate: Translate,
  bindings: Bindings,
): ReactNode {
  if (!Object.hasOwn(elements, tag)) throw new Error(`Unexpected view element ${tag}`);
  const props: Record<string, unknown> = body ? { className: body } : {};
  for (const [key, value] of Object.entries(attrs))
    if (tag === "rect" && key === "transform") props.transform = value;
    else property(key, value, props, bindings, attrs.data ?? "");
  return createElement(elements[tag], props, ...drawChildren(children, props, translate, bindings));
}

function drawChildren(
  children: readonly ViewNode[],
  props: Record<string, unknown>,
  translate: Translate,
  bindings: Bindings,
) {
  const output: ReactNode[] = [];
  for (const child of children) {
    if (child.tag !== ":") output.push(draw(child, translate, bindings));
    else if ((child.body === "aria-label" || child.body === "placeholder") && child.children)
      props[child.body] = content(child.children[0], translate);
    else throw new Error("Unexpected translated attribute");
  }
  return output;
}

export function View({ request, bindings = {} }: { request: unknown; bindings?: Bindings }) {
  const translate = useViewMessages();
  return draw(decode(callEngine(request)).tree.root, translate, bindings);
}
