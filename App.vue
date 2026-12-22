<script setup lang="ts">
import Stage from './Stage.vue'
import {ref} from 'vue'
const vertical=ref(false),locked=ref(false)
window.onkeydown=e=>{if(e.key==='r')locked.value=!locked.value}
</script>
<template><Stage :vertical="vertical" playing title="After Rain" artist="Lin · Piano" bg="" :progress="37" time="01:17" total="03:28" wave/><nav v-if="!locked"><button @click="vertical=!vertical">切换比例</button><button @click="locked=true">锁定 · R 退出</button></nav></template>
<style>#app{display:grid;place-items:center;height:100dvh}nav{position:fixed;bottom:4%;background:#292622ef;border-radius:40px;padding:8px}button{background:none;color:white;border:none;height:44px}</style>
