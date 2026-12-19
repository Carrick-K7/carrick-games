import {loadImage} from '@napi-rs/canvas'
import {readFile} from 'node:fs/promises'
import {loadProducts} from './dist/catalog.js'
await loadProducts(async src=>loadImage(await readFile(new URL('./dist/'+src,import.meta.url))))
import {prepareArt} from './dist/scene-art.js'
await prepareArt(async src=>loadImage(src.startsWith('data:')?src:await readFile(new URL('./dist/'+src,import.meta.url))))
