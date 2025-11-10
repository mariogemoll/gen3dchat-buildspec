// BuildSpec: A declarative, secure format for 3D geometry with Zod validation
import { z } from 'zod'

/* ---------- Zod schemas ---------- */
const vec2 = z.tuple([z.number(), z.number()])
const vec3 = z.tuple([z.number(), z.number(), z.number()])
const rgb = z.tuple([z.number(), z.number(), z.number()]).optional()
const segments = z.number().int().min(3).max(512).optional()

export type Node = z.infer<typeof NodeSchema>
export type BuildSpec = z.infer<typeof SpecSchema>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const NodeSchema: z.ZodType<any> = z.lazy(() =>
  z.discriminatedUnion('op', [
    // 3D Primitives
    z.object({ op: z.literal('cuboid'), size: vec3 }),
    z.object({ op: z.literal('cylinder'), radius: z.number(), height: z.number(), segments }),
    z.object({ op: z.literal('sphere'), radius: z.number(), segments }),

    // 2D Primitives
    z.object({ op: z.literal('circle'), radius: z.number(), segments }),
    z.object({ op: z.literal('rectangle'), size2d: vec2 }),
    z.object({ op: z.literal('polygon'), points: z.array(vec2).min(3) }),

    // Transforms
    z.object({ op: z.literal('translate'), offset: vec3, child: NodeSchema }),
    z.object({ op: z.literal('rotate'), degrees: vec3, child: NodeSchema }),
    z.object({ op: z.literal('scale'), factor: vec3, child: NodeSchema }),
    z.object({ op: z.literal('mirror'), normal: vec3, child: NodeSchema }),
    z.object({ op: z.literal('color'), rgb, child: NodeSchema }),

    // Boolean operations
    z.object({ op: z.literal('union'), args: z.array(NodeSchema).min(1) }),
    z.object({ op: z.literal('subtract'), a: NodeSchema, b: NodeSchema }),
    z.object({ op: z.literal('intersect'), a: NodeSchema, b: NodeSchema }),

    // Shape operations
    z.object({ op: z.literal('hull'), args: z.array(NodeSchema).min(2) }),
    z.object({ op: z.literal('offset'), delta: z.number().optional(), child: NodeSchema }),

    // Extrusions
    z.object({
      op: z.literal('extrudeLinear'),
      height: z.number(),
      shape2d: NodeSchema,
    }),
    z.object({
      op: z.literal('extrudeRotate'),
      angleDeg: z.number().optional(),
      degrees: vec3.optional(),
      segments,
      shape2d: NodeSchema,
    }),

    // Arrays (patterns)
    z.object({
      op: z.literal('arrayLinear'),
      count: z.number().int().min(1).max(512),
      step: vec3,
      child: NodeSchema,
    }),
    z.object({
      op: z.literal('arrayPolar'),
      count: z.number().int().min(1).max(512),
      radius: z.number(),
      startDeg: z.number().optional(),
      endDeg: z.number().optional(),
      child: NodeSchema,
    }),
  ])
)

export const SpecSchema = z.object({
  version: z.literal(1),
  units: z.enum(['mm', 'cm', 'm', 'in', 'ft']).default('mm'),
  root: NodeSchema,
})

/* ---------- Validation entrypoint ---------- */
export function validateSpec(input: unknown): BuildSpec {
  const parsed = SpecSchema.safeParse(input)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    const where = first?.path?.join('.') || 'root'
    throw new Error(`BuildSpec invalid at ${where}: ${first?.message}`)
  }
  return parsed.data
}
