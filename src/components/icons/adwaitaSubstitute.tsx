import type { IconSubstitute } from './iconSubstitute';
import { Symbolic } from './Symbolic';
import { SYMBOLIC_FOR } from './symbolicSet';

/** The desktop's stand-in for each stroke icon that has an Adwaita symbolic counterpart. */
export const adwaitaSubstitute: IconSubstitute = (name, props) => {
  const symbolic = SYMBOLIC_FOR[name];
  return symbolic ? <Symbolic name={symbolic} {...props} /> : null;
};
