// @vitest-environment jsdom
import React from 'react';
import {expect,it} from 'vitest';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {OperationForm} from '@/app/(admin)/admin/commerce/operations/operation-form';
it('displays the server action error and permits retry',async()=>{
 render(<OperationForm action={async()=>({ok:false,error:'Payment rejected'})}><button>Save operation</button></OperationForm>);
 fireEvent.submit(screen.getByRole('button',{name:'Save operation'}).closest('form')!);
 await waitFor(()=>expect(screen.getByRole('alert').textContent).toContain('Payment rejected'));
 expect(screen.getByRole('button',{name:'Save operation'}).hasAttribute('disabled')).toBe(false);
});
