import { Group, Vector2, type Scene } from 'three'
import { createLand } from './cove.ts'
import { ground, meadow, stream } from './landscape.ts'
import { forest } from './forest.ts'
import { lodge } from './lodge.ts'
import { addCourse } from './training.ts'

export function addVale(scene: Scene, time: { value: number }) {
  const land = createLand()
  const field = meadow(land, time),
    trees = forest(land, time),
    cabin = lodge()
  const vale = new Group(),
    lab = new Group()
  addCourse(lab)
  lab.visible = false
  vale.add(ground(land), field, trees.root, cabin.root, stream(time))
  scene.add(vale, lab)
  const position = new Vector2()
  return {
    land,
    showLab(active: boolean) {
      lab.visible = active
      vale.visible = !active
    },
    update(x: number, z: number) {
      if (!vale.visible) return
      position.set(x, z)
      for (const patch of field.children)
        patch.visible =
          position.distanceToSquared(patch.userData.center) < 32 * 32
      trees.update(x, z)
      cabin.update(time.value)
    },
  }
}
