import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../api/axios.js'
import { useAuth } from '../context/useAuth.js'
import { useSocket } from '../context/useSocket.js'
import { useToast } from '../components/toast/useToast.js'
import BookingChatPanel from '../components/BookingChatPanel.jsx'
import BookingDetail from './BookingDetail.jsx'

vi.mock('../api/axios.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}))

vi.mock('../context/useAuth.js', () => ({ useAuth: vi.fn() }))
vi.mock('../context/useSocket.js', () => ({ useSocket: vi.fn() }))
vi.mock('../components/toast/useToast.js', () => ({ useToast: vi.fn() }))

const socket = {
  on: vi.fn(),
  off: vi.fn(),
}

const ownerId = 'customer-1'

function createBooking({ status = 'Requested', customerId = ownerId } = {}) {
  return {
    id: 'booking-1',
    trackingNumber: 'SH-2026-0001',
    customer: { id: customerId, name: 'Customer', username: 'customer' },
    provider: null,
    service: { id: 'service-1', name: 'Plumbing repair', category: 'home', basePrice: 1500 },
    category: 'home',
    area: 'Gulberg',
    address: '12 Example Street',
    scheduledAt: '2026-12-24T12:00:00.000Z',
    notes: '',
    status,
    price: 1500,
    paymentStatus: 'unpaid',
  }
}

function renderBookingDetail({ user, status = 'Requested', customerId = ownerId } = {}) {
  const booking = createBooking({ status, customerId })
  api.get.mockImplementation(async (path) => {
    if (path.endsWith('/history')) return { data: { history: [] } }
    if (path.endsWith('/messages')) return { data: { messages: [] } }
    return { data: { booking } }
  })
  useAuth.mockReturnValue({ user })

  render(
    <MemoryRouter initialEntries={['/bookings/booking-1']}>
      <Routes>
        <Route path="/bookings/:id" element={<BookingDetail />} />
      </Routes>
    </MemoryRouter>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  useSocket.mockReturnValue({ socket, lastStatusEvent: null })
  useToast.mockReturnValue({ success: vi.fn(), error: vi.fn() })
})

afterEach(cleanup)

describe('BookingDetail payment and cancellation controls', () => {
  it('shows Pay to the booking customer', async () => {
    renderBookingDetail({ user: { id: ownerId, role: 'customer' } })

    expect(await screen.findByRole('button', { name: /Pay with wallet/ })).toBeInTheDocument()
  })

  it('hides Pay and Cancel from a non-owner customer', async () => {
    renderBookingDetail({ user: { id: 'customer-2', role: 'customer' } })

    await screen.findByRole('heading', { name: 'Plumbing repair' })
    expect(screen.queryByRole('button', { name: /Pay with wallet/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
  })

  it('hides Pay and Cancel from providers', async () => {
    renderBookingDetail({ user: { id: 'provider-1', role: 'provider' } })

    await screen.findByRole('heading', { name: 'Plumbing repair' })
    expect(screen.queryByRole('button', { name: /Pay with wallet/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
  })

  it.each(['Requested', 'Accepted'])('shows Cancel to the owner for %s bookings', async (status) => {
    renderBookingDetail({ user: { id: ownerId, role: 'customer' }, status })

    expect(await screen.findByRole('button', { name: 'Cancel booking' })).toBeInTheDocument()
  })

  it.each(['In Progress', 'Completed', 'Cancelled'])('hides Cancel for %s bookings', async (status) => {
    renderBookingDetail({ user: { id: ownerId, role: 'customer' }, status })

    await screen.findByRole('heading', { name: 'Plumbing repair' })
    expect(screen.queryByRole('button', { name: 'Cancel booking' })).not.toBeInTheDocument()
  })

  it('allows admins to see Cancel but not Pay for a Requested booking', async () => {
    renderBookingDetail({ user: { id: 'admin-1', role: 'admin' } })

    expect(await screen.findByRole('button', { name: 'Cancel booking' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Pay with wallet/ })).not.toBeInTheDocument()
  })
})

describe('BookingChatPanel', () => {
  it.each(['Completed', 'Cancelled'])('is read-only when status is %s', async (status) => {
    api.get.mockResolvedValue({ data: { messages: [] } })
    render(
      <BookingChatPanel
        bookingId="booking-1"
        providerAssigned
        status={status}
      />
    )

    expect(await screen.findByText('Read-only')).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Message' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send' })).not.toBeInTheDocument()
    expect(api.get).toHaveBeenCalledWith('/bookings/booking-1/messages')
    expect(socket.on).toHaveBeenCalledWith('message:new', expect.any(Function))
  })
})
