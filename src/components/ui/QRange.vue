<template>
  <div
    class="q-range"
    role="slider"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :aria-valuenow="numeric"
    tabindex="0"
    @pointerdown="onDown"
    @keydown="onKey"
  >
    <div class="q-range-handle-container">
      <div class="q-range-track"></div>
      <div class="q-range-track active-track" :style="{ width: pct + '%' }"></div>
      <div
        class="q-range-handle"
        :class="{ dragging: dragging, 'handle-at-minimum': numeric <= min }"
        :style="{ left: pct + '%' }"
      ></div>
    </div>
  </div>
</template>
<script>
export default {
  name: 'QRange',
  props: {
    modelValue: { default: 0 },
    min: { type: Number, default: 0 },
    max: { type: Number, default: 100 },
    step: { type: Number, default: 1 }
  },
  emits: ['update:modelValue'],
  data() {
    return { dragging: false }
  },
  computed: {
    numeric() {
      const n = Number(this.modelValue)
      return Number.isFinite(n) ? n : this.min
    },
    pct() {
      const span = this.max - this.min
      if (!span) return 0
      return ((this.numeric - this.min) / span) * 100
    }
  },
  methods: {
    snap(value) {
      const step = this.step || 1
      let n = this.min + Math.round((value - this.min) / step) * step
      if (n < this.min) n = this.min
      if (n > this.max) n = this.max
      const decimals = (String(step).split('.')[1] || '').length
      return Number(n.toFixed(decimals))
    },
    valueFromEvent(event) {
      const box = this.$el.getBoundingClientRect()
      const x = Math.min(Math.max(event.clientX - box.left, 0), box.width)
      const ratio = box.width ? x / box.width : 0
      return this.snap(this.min + ratio * (this.max - this.min))
    },
    onDown(event) {
      if (event.pointerType === 'touch' && !event.isPrimary) return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      // A phone otherwise treats the drag as a page pan and cancels the pointer
      // after the tap that set the value.
      if (event.pointerType !== 'mouse' && event.cancelable) event.preventDefault()
      this.dragging = true
      this._pointerId = event.pointerId
      this.$emit('update:modelValue', this.valueFromEvent(event))
      if (this.$el.setPointerCapture) {
        try { this.$el.setPointerCapture(event.pointerId) } catch (e) { }
      }
      window.addEventListener('pointermove', this.onMove)
      window.addEventListener('pointerup', this.onUp)
      window.addEventListener('pointercancel', this.onUp)
    },
    onMove(event) {
      if (!this.dragging) return
      if (this._pointerId != null && event.pointerId !== this._pointerId) return
      if (event.cancelable) event.preventDefault()
      this.$emit('update:modelValue', this.valueFromEvent(event))
    },
    onUp(event) {
      if (event && this._pointerId != null && event.pointerId != null && event.pointerId !== this._pointerId) return
      this.dragging = false
      if (this._pointerId != null && this.$el && this.$el.hasPointerCapture) {
        try {
          if (this.$el.hasPointerCapture(this._pointerId)) this.$el.releasePointerCapture(this._pointerId)
        } catch (e) { }
      }
      this._pointerId = null
      window.removeEventListener('pointermove', this.onMove)
      window.removeEventListener('pointerup', this.onUp)
      window.removeEventListener('pointercancel', this.onUp)
    },
    onKey(event) {
      const big = Math.max(this.step, (this.max - this.min) / 10)
      let next = null
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = this.numeric + this.step
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = this.numeric - this.step
      else if (event.key === 'PageUp') next = this.numeric + big
      else if (event.key === 'PageDown') next = this.numeric - big
      else if (event.key === 'Home') next = this.min
      else if (event.key === 'End') next = this.max
      if (next === null) return
      event.preventDefault()
      this.$emit('update:modelValue', this.snap(next))
    }
  },
  beforeUnmount() {
    this.onUp()
  }
}
</script>
<style>
.q-range {
  touch-action: none;
}
</style>
