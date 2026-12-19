// The shop picker and the view through its doors share the same in-game render.
import {previews} from './views.js'
export const art={}
export async function prepareArt(read=async src=>{
 const im=new Image()
 im.src=src
 await im.decode()
 return im
}){
 await Promise.all(['./people.webp','./windows.webp',...previews].map(async(src,i)=>{
  try{art[i<2?['faces','windows'][i]:i-2]=await read(src)}
  catch(error){console.warn('Artwork unavailable',i,error)}
 }))
}
