export function UniversalButton({ variant='ghost', size='md', className='', type='button', ...props }) {
  return <button {...props} type={type} className={`universal-button ub-${variant} ub-${size} ${className}`}/>
}
