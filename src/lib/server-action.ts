import { z } from 'zod';

type ActionContext = { userId: string; role?: string };

export async function runServerAction<Input, Output>(options: {
  input: Input;
  schema: z.ZodType<Input>;
  authorize: () => Promise<ActionContext | null>;
  permission?: (context: ActionContext) => boolean;
  execute: (input: Input, context: ActionContext) => Promise<Output>;
  audit?: (context: ActionContext, output: Output) => Promise<void>;
}) {
  const context = await options.authorize();
  if (!context || (options.permission && !options.permission(context))) throw new Error('UNAUTHORIZED');
  const input = options.schema.parse(options.input);
  const output = await options.execute(input, context);
  await options.audit?.(context, output);
  return output;
}
