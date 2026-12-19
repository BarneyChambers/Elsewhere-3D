// Only this fixed vocabulary can address the bank. The same literal line
// travels to peers and appears in the live region, including when muted.
export const orders=['Get out of here!','Go! Get out of here!','Go away!']
export const attackOrder='Hit ’em!'
const families=new Map([[orders[0],'getOut'],[orders[1],'goGetOut'],[orders[2],'goAway'],[attackOrder,'hitEm']])
export const spokenLine=line=>families.get(line)
