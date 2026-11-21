import type Anthropic from '@anthropic-ai/sdk';
import type { ToolMeta } from './policy';

// Every action Kin can take is a tool. Each one says what kind of thing it is (for the ask-first rules),
// how to explain itself on an approval card, and how to run.

export type KinTool<A = Record<string, unknown>> = {
  def: Anthropic.Tool;
  meta: ToolMeta;
  /** One short line for the approval card, e.g. "Send email to Ada: 'Running late'". */
  describe: (args: A) => string;
  run: (args: A) => Promise<string>;
  /** Only in the Full APK (WhatsApp, SMS, calls, phone control). */
  fullOnly?: boolean;
  /** Hidden when its service isn't connected (e.g. Gmail not linked yet). */
  available?: () => boolean;
};

const registry = new Map<string, KinTool>();

export function registerTool<A>(t: KinTool<A>) {
  registry.set(t.def.name, t as unknown as KinTool);
}

export const getTool = (name: string) => registry.get(name);

export function activeTools(isFull: boolean): KinTool[] {
  return [...registry.values()].filter((t) => (isFull || !t.fullOnly) && (t.available?.() ?? true));
}

type Props = Record<string, { type: string | string[]; description: string; enum?: string[]; items?: object }>;

/** Small helper so tool definitions stay short. All tools are strict: schema-valid args or nothing. */
export function schema(name: string, description: string, properties: Props, required: string[] = Object.keys(properties)): Anthropic.Tool {
  return {
    name,
    description,
    strict: true,
    input_schema: { type: 'object', properties, required, additionalProperties: false },
  } as Anthropic.Tool;
}
