const {sqrt,atan,PI}=Math

// Cosine-weighted solid angle subtended by a rectangular underside.
// Integral h² / (pi * (x²+z²+h²)²) over a rectangle, split at the origin.
export function occlusion(x,z,w,d,h){
 const a=w+x,b=w-x,c=d+z,e=d-z
 const u=sqrt(a*a+h*h),v=sqrt(b*b+h*h),s=sqrt(c*c+h*h),t=sqrt(e*e+h*h)
 return (a/u*(atan(c/u)+atan(e/u))+b/v*(atan(c/v)+atan(e/v))
   +c/s*(atan(a/s)+atan(b/s))+e/t*(atan(a/t)+atan(b/t)))/(2*PI)
}
