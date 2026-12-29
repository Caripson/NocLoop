// The same two continuous surfaces form the header symbol, favicon and
// downloadable vector. The wordmark remains real text in every layout.
export function Mark() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      class="mark"
      width="60"
      height="48"
      viewBox="-2 0 60 48"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nl-ribbon" x1="0%" y1="100%" x2="95%" y2="20%">
          <stop stop-color="#293df2" />
          <stop offset=".54" stop-color="#346dff" />
          <stop offset="1" stop-color="#11dac8" />
        </linearGradient>
        <linearGradient id="nl-fold" x1="20%" y1="10%" x2="55%" y2="90%">
          <stop stop-color="#302ade" />
          <stop offset=".53" stop-color="#485fff" />
          <stop offset="1" stop-color="#359eff" />
        </linearGradient>
      </defs>
      <path
        fill="url(#nl-ribbon)"
        d="M1 34 14.6 9c3-5.8 9.3-5.8 12.6-.4l10.2 17.5L46.7 9a5.15 5.15 0 0 1 9.1 4.7L41.8 39c-2.6 4.7-9 5-12.1.1L19 21 10.1 39a5.3 5.3 0 0 1-9.1-5"
      />
      <path
        fill="url(#nl-fold)"
        d="M9 19.3 14.6 9c3-5.8 9.3-5.8 12.6-.4l10.2 17.5q4.1 7 10 2.8L41.8 39c-2.6 4.7-9 5-12.1.1L19 21q-4.1-7-10-1.7"
      />
    </svg>
  )
}
