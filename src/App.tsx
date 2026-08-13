import { Routes, Route, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { CoinBurstLayer } from './components/CoinBurst'
import Home from './modules/Home'
import Chat from './modules/Chat'
import Health from './modules/Health'
import English from './modules/English'
import Period from './modules/Period'
import Outfit from './modules/Outfit'
import Games from './modules/Games'
import Pet from './modules/Pet'
import Album from './modules/Album'
import More from './modules/More'
import Settings from './modules/Settings'
import Bind from './modules/Bind'
import Login from './modules/Login'
import MemoryMatch from './modules/games/MemoryMatch'
import CoinCatch from './modules/games/CoinCatch'
import Merge2048 from './modules/games/Merge2048'
import CoupleQuiz from './modules/games/CoupleQuiz'
import KartRace from './modules/games/KartRace'

export default function App() {
  const loc = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/health" element={<Health />} />
        <Route path="/english" element={<English />} />
        <Route path="/period" element={<Period />} />
        <Route path="/outfit" element={<Outfit />} />
        <Route path="/games" element={<Games />} />
        <Route path="/pet" element={<Pet />} />
        <Route path="/game/memory" element={<MemoryMatch />} />
        <Route path="/game/coincatch" element={<CoinCatch />} />
        <Route path="/game/kart" element={<KartRace />} />
        <Route path="/game/merge2048" element={<Merge2048 />} />
        <Route path="/game/couple" element={<CoupleQuiz />} />
        <Route path="/album" element={<Album />} />
        <Route path="/more" element={<More />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/bind" element={<Bind />} />
        <Route path="/login" element={<Login />} />
      </Routes>
      <CoinBurstLayer />
    </>
  )
}
