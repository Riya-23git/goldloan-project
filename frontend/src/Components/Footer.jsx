import React from 'react';

function Footer() {
	return (
		<div className="w-full bg-ink-900 border-t border-gold-500/10 px-6 md:px-10 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-1.5">
			<p className="text-ink-400 text-xs font-medium tracking-wide m-0">
				Version <span className="text-ink-200">0.0.1</span>
			</p>
			<p className="text-ink-400 text-xs font-medium tracking-wide m-0">
				Empowered by <span className="text-gold-500">Brighton Cloud Technologies</span>
			</p>
		</div>
	);
}
export default Footer;
