// Original Base Flow rules; no external services. Dates are calendar days, independent of host clock.
export function addDays(value,n){const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export function businessDue(value,holidays,n=3){const skip=new Set(holidays);let day=value,left=n;while(left){day=addDays(day,1);const w=new Date(day+'T12:00:00Z').getUTCDay();if(w!==0&&w!==6&&!skip.has(day))left--}return day}
