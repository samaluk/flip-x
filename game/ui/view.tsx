"use client";

import * as Schema from "effect/Schema";
import { AlertCircleIcon } from "lucide-react";
import { createElement, type ElementType, type ReactNode, type SyntheticEvent } from "react";

import { callEngine } from "@/game/logic/wasm-module";
import { getPlayerColor } from "@/shared/lib/player-colors";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { Skeleton } from "@/shared/ui/skeleton";
import { useViewMessages } from "./view-messages";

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
  Skeleton,
};

export type Bindings = {
  click?: Record<string, (value: string) => void>;
  change?: Record<string, (value: string) => void>;
  submit?: Record<string, () => void>;
};
type Translate = ReturnType<typeof useViewMessages>;

function content(node: ViewNode, translate: Translate): string {
  if (node.tag === "#") return node.body;
  if (node.tag !== "@") throw new Error("Expected a message or literal text");
  const args = { ...node.props };
  for (const param of node.children ?? [])
    args[param.body] = content(param.children?.[0] ?? param, translate);
  return translate(node.body, args);
}

function property(
  key: string,
  value: string,
  props: Record<string, unknown>,
  bindings: Bindings,
  data: string,
) {
  switch (key) {
    case "disabled":
      props.disabled = value === "true";
      return;
    case "maxLength":
      props.maxLength = Number(value);
      return;
    case "click":
      props.onClick = () => bindings.click?.[value](data);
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
        bindings.change?.[value](event.currentTarget.value);
      return;
    case "swatch": {
      const color = getPlayerColor(value);
      props.className = color.swatchClass;
      props["aria-label"] = color.label;
      return;
    }
    case "key":
    case "variant":
    case "size":
    case "type":
    case "value":
    case "id":
    case "htmlFor":
    case "radius":
    case "aria-hidden":
    case "data-session-ready":
      props[key] = value;
      return;
    default:
      throw new Error(`Unexpected view property ${key}`);
  }
}

function draw(node: ViewNode, translate: Translate, bindings: Bindings): ReactNode {
  const { tag, body, children = [] } = node;
  if (tag === "-") return null;
  if (tag === "@" || tag === "#") return content(node, translate);
  if (!Object.hasOwn(elements, tag)) throw new Error(`Unexpected view element ${tag}`);
  const props: Record<string, unknown> = body ? { className: body } : {};
  for (const [key, value] of Object.entries(node.props ?? {}))
    property(key, value, props, bindings, node.props?.data ?? "");
  const output: ReactNode[] = [];
  for (const child of children) {
    if (child.tag !== ":") output.push(draw(child, translate, bindings));
    else if ((child.body === "aria-label" || child.body === "placeholder") && child.children)
      props[child.body] = content(child.children[0], translate);
    else throw new Error("Unexpected translated attribute");
  }
  return createElement(elements[tag], props, ...output);
}

export function View({ request, bindings = {} }: { request: unknown; bindings?: Bindings }) {
  const translate = useViewMessages();
  return draw(decode(callEngine(request)).tree.root, translate, bindings);
}
