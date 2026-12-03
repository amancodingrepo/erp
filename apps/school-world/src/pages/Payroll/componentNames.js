import {componentDisplayName} from '../../../shared/payrollComponentNames.js';
export const normalizeComponentName=value=>String(value??'').trim().replace(/\s+/gu,' ').toLowerCase();

export function findComponentByName(components,name,exceptId){
 const key=normalizeComponentName(name);
 if(!key)return undefined;
 const matches=components.filter(item=>item.id!==exceptId&&normalizeComponentName(componentDisplayName(item))===key);
 return matches.find(item=>!item.archived_at)||matches[0];
}

export {componentDisplayName};
