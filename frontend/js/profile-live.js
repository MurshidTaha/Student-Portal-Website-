document.addEventListener('DOMContentLoaded', async()=>{
    if(!authService.isAuthenticated()){location.href='login.html';return;}
    const root=document.getElementById('academic-content');const status=document.createElement('p');status.setAttribute('role','status'); const form=document.createElement('form');root.append(form,status);
    const fields={};for(const field of ['fullName','department','semester','phone']){const label=document.createElement('label');label.textContent=field==='fullName'?'Full name':field.charAt(0).toUpperCase()+field.slice(1);const input=document.createElement('input');input.name=field;if(field==='semester'){input.type='number';input.min=1;input.max=8;} label.append(input);form.append(label);fields[field]=input;}
    const button=document.createElement('button');button.textContent='Save profile';button.className='btn btn-primary';form.append(button);
    try{const result=await apiService.getUserProfile();if(!result?.success)throw new Error('Unable to load profile');for(const field of Object.keys(fields))fields[field].value=result.user.profile?.[field]??'';}catch(error){status.textContent=error.message;}
    form.onsubmit=async event=>{event.preventDefault();button.disabled=true;try{const profile=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value]));if(!profile.semester)delete profile.semester;const result=await authService.updateProfile({profile});if(!result.success)throw new Error(result.message);status.textContent='Profile saved.';}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};
});
