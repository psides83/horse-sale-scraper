'use client';
import {cloneElement,useEffect,useRef,useState,type ReactElement} from 'react';

/** Give charts real pixel dimensions, including after offscreen mobile layout. */
export default function ChartContainer({children,width='100%',height='100%'}:{children:ReactElement<{width?:number;height?:number}>;width?:string;height?:string}){
 const ref=useRef<HTMLDivElement>(null);
 const [size,setSize]=useState({width:0,height:0});
 useEffect(()=>{
  const element=ref.current;
  if(!element)return;
  const measure=()=>{
   const box=element.getBoundingClientRect();
   const width=Math.floor(box.width),height=Math.floor(box.height);
   if(width>0&&height>0)setSize(previous=>previous.width===width&&previous.height===height?previous:{width,height});
  };
  measure();
  const frame=requestAnimationFrame(measure);
  const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure);
  resize?.observe(element);
  const visible=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))measure();});
  visible?.observe(element);
  window.addEventListener('resize',measure);
  window.addEventListener('pageshow',measure);
  window.visualViewport?.addEventListener('resize',measure);
  return()=>{cancelAnimationFrame(frame);resize?.disconnect();visible?.disconnect();window.removeEventListener('resize',measure);window.removeEventListener('pageshow',measure);window.visualViewport?.removeEventListener('resize',measure);};
 },[]);
 return <div ref={ref} className="chart-container" style={{width,height,minWidth:0,flexShrink:0}}>{size.width>0&&size.height>0?cloneElement(children,size):null}</div>;
}
