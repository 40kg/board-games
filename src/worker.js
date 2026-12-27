import { choose } from './ai.js'
self.onmessage = ({ data }) => self.postMessage(choose(data.state, data.level))
