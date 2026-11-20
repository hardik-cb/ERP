import { useEffect, useState } from 'react'
import { silverAsk, watchLiveRates } from './liveRates'

// Live bhav for the Pase / Metal / Transaction popups: the Silver 99.99 ask from
// the shared live feed. { rate: number | null, status }
export default function useLiveBhav() {
  const [state, setState] = useState(null)
  useEffect(() => watchLiveRates(setState, { restUrl: '/api/live-latest' }), [])
  return { rate: silverAsk(state), status: state?.status || 'connecting' }
}
