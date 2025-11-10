// BuildSpec to JSCAD converter
import { primitives, transforms, booleans, hulls, extrusions, expansions } from '@jscad/modeling'
import type { Node } from './buildspec'

// JSCAD geometry types are opaque, so we use any for the return types
type Geometry = any // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Convert BuildSpec to JSCAD geometry
 * This provides a secure, sandboxed way to generate 3D models
 * without executing arbitrary JavaScript code
 */
export function buildJscadFromSpec(root: Node): Geometry {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  const toRad3 = (d: number[]) => d.map(v => v * Math.PI / 180)

  function visit(n: Node): Geometry {
    switch (n.op) {
      // 3D Primitives
      case 'cuboid':
        return primitives.cuboid({ size: n.size })

      case 'cylinder':
        return primitives.cylinder({
          height: n.height,
          radius: n.radius,
          segments: clamp(n.segments ?? 32, 3, 256)
        })

      case 'sphere':
        return primitives.sphere({
          radius: n.radius,
          segments: clamp(n.segments ?? 32, 8, 256)
        })

      // 2D Primitives
      case 'circle':
        return primitives.circle({
          radius: n.radius,
          segments: clamp(n.segments ?? 64, 8, 256)
        })

      case 'rectangle':
        return primitives.rectangle({ size: n.size2d })

      case 'polygon':
        return primitives.polygon({ points: n.points })

      // Transforms
      case 'translate':
        return transforms.translate(n.offset, visit(n.child))

      case 'rotate':
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return transforms.rotate(toRad3(n.degrees) as any, visit(n.child))

      case 'scale':
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return transforms.scale(n.factor as any, visit(n.child))

      case 'mirror':
        return transforms.mirror({ normal: n.normal }, visit(n.child))

      case 'color':
        return visit(n.child)

      // Boolean operations
      case 'union':
        return booleans.union(...n.args.map(visit))

      case 'subtract':
        return booleans.subtract(visit(n.a), visit(n.b))

      case 'intersect':
        return booleans.intersect(visit(n.a), visit(n.b))

      // Shape operations
      case 'hull':
        return hulls.hull(...n.args.map(visit))

      case 'offset':
        return expansions.offset({ delta: n.delta ?? 1 }, visit(n.child))

      // Extrusions
      case 'extrudeLinear': {
        const child = visit(n.shape2d)
        return extrusions.extrudeLinear({ height: n.height }, child)
      }

      case 'extrudeRotate': {
        const angle = (n.angleDeg ?? n.degrees?.[2] ?? 360) * Math.PI / 180
        const child = visit(n.shape2d)
        return extrusions.extrudeRotate(
          { angle, segments: clamp(n.segments ?? 64, 8, 256) },
          child
        )
      }

      // Arrays (patterns)
      case 'arrayLinear': {
        const items = []
        for (let i = 0; i < n.count; i++) {
          items.push(
            transforms.translate(
              [n.step[0] * i, n.step[1] * i, n.step[2] * i],
              visit(n.child)
            )
          )
        }
        return booleans.union(...items)
      }

      case 'arrayPolar': {
        const items = []
        const start = (n.startDeg ?? 0) * Math.PI / 180
        const end = (n.endDeg ?? 360) * Math.PI / 180
        for (let i = 0; i < n.count; i++) {
          const t = n.count === 1 ? 0 : i / (n.count - 1)
          const ang = start + (end - start) * t
          const x = Math.cos(ang) * n.radius
          const y = Math.sin(ang) * n.radius
          items.push(transforms.translate([x, y, 0], visit(n.child)))
        }
        return booleans.union(...items)
      }
    }
  }

  return visit(root)
}
