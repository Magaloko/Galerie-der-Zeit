// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HeroLogoSpotlight } from '@/components/home/hero-logo-spotlight';

let reduced=false;
beforeEach(()=>{
  reduced=false;
  vi.stubGlobal('matchMedia',vi.fn((query:string)=>({matches:query.includes('prefers-reduced-motion')?reduced:false,addEventListener:vi.fn(),removeEventListener:vi.fn()})));
  vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));
  vi.stubGlobal('cancelAnimationFrame',vi.fn());
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});

it('reveals the second logo when the pointer moves over foreground content',()=>{
  const {container}=render(<HeroLogoSpotlight/>);
  const stage=container.querySelector('section > div') as HTMLElement;
  fireEvent.pointerMove(screen.getByRole('link',{name:'Открыть каталог'}),{clientX:230,clientY:140});
  expect(stage.style.getPropertyValue('--mx')).toBe('230px');
  expect(stage.style.getPropertyValue('--my')).toBe('140px');
});

it('keeps reduced-motion spotlight static even under the pointer',()=>{
  reduced=true;
  const {container}=render(<HeroLogoSpotlight/>);
  const stage=container.querySelector('section > div') as HTMLElement;
  const initial=stage.style.getPropertyValue('--mx');
  fireEvent.pointerMove(stage,{clientX:230,clientY:140});
  expect(stage.style.getPropertyValue('--mx')).toBe(initial);
  expect(requestAnimationFrame).not.toHaveBeenCalled();
});

it('keeps the reveal under the pointer for a smaller configured logo',()=>{
  const {container}=render(<HeroLogoSpotlight logoScale={40}/>);
  const stage=container.querySelector('section > div') as HTMLElement;
  vi.spyOn(stage,'getBoundingClientRect').mockReturnValue({x:0,y:0,left:0,top:0,width:1000,height:800,right:1000,bottom:800,toJSON:()=>({})});
  fireEvent.pointerMove(screen.getByRole('link',{name:'Открыть каталог'}),{clientX:700,clientY:300});
  // The mask is inside the scaled logo wrapper; invert its center transform.
  expect(stage.style.getPropertyValue('--mx')).toBe('1000px');
  expect(stage.style.getPropertyValue('--my')).toBe('150px');
});

it('allows vertical touch scrolling from the logo to the products below',()=>{
  const {container}=render(<HeroLogoSpotlight/>);
  expect((container.querySelector('[style*="touch-action"]') as HTMLElement)?.style.touchAction).toBe('pan-y');
});
