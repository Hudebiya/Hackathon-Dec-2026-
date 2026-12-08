import { ArrowLeft, CalendarCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import api from '../api/axios.js'
import { useToast } from '../components/toast/useToast.js'
import { formatCurrency } from '../utils/roles.js'
import './Admin.css'

const SUGGESTED_AREAS = ['Gulberg', 'DHA', 'Model Town', 'Johar Town', 'Bahria Town', 'Clifton', 'F-7', 'G-11']

function localDateTimeValue(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function validateScheduledDateTime(value) {
  return new Date(value).getTime() >= Date.now() || 'Please choose a future date and time.'
}

function defaultScheduledValue() {
  const date = new Date(Date.now() + 2 * 60 * 60 * 1000)
  date.setMinutes(0, 0, 0)
  return localDateTimeValue(date)
}

function BookingForm() {
  const { serviceId: paramServiceId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const [services, setServices] = useState([])
  const [loadingServices, setLoadingServices] = useState(true)
  const [submitError, setSubmitError] = useState('')

  const initialServiceId = paramServiceId || location.state?.service?.id || ''

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      serviceId: initialServiceId,
      area: '',
      address: '',
      scheduledAt: defaultScheduledValue(),
      notes: '',
    },
  })

  useEffect(() => {
    let active = true
    api.get('/services')
      .then(({ data }) => {
        if (!active) return
        const list = data?.services || []
        setServices(list)
        if (!initialServiceId && list.length) {
          setValue('serviceId', list[0].id)
        } else if (initialServiceId) {
          setValue('serviceId', initialServiceId)
        }
      })
      .catch((err) => {
        if (!active) return
        toast.error(err.response?.data?.message || 'Unable to load services.')
      })
      .finally(() => {
        if (active) setLoadingServices(false)
      })

    return () => {
      active = false
    }
  }, [initialServiceId, setValue, toast])

  const selectedServiceId = useWatch({ control, name: 'serviceId' })
  const selectedService = useMemo(
    () => services.find((item) => item.id === selectedServiceId) || location.state?.service || null,
    [services, selectedServiceId, location.state]
  )

  const onSubmit = async (values) => {
    setSubmitError('')
    try {
      const { data } = await api.post('/bookings', {
        serviceId: values.serviceId,
        area: values.area.trim(),
        address: values.address.trim(),
        scheduledAt: new Date(values.scheduledAt).toISOString(),
        notes: values.notes.trim(),
      })
      toast.success(`Booking ${data.booking.trackingNumber} requested!`)
      navigate(`/bookings/${data.booking.id}`)
    } catch (err) {
      const message = err.response?.data?.message || 'Unable to create booking.'
      setSubmitError(message)
      toast.error(message)
    }
  }

  return (
    <div className="dashboard-page admin-page">
      <header className="admin-page-heading dashboard-enter">
        <div>
          <p className="dashboard-eyebrow">New Request</p>
          <h2 className="admin-page-title">Book a Service</h2>
          <p className="dashboard-muted-copy">
            Provide your area, address, and preferred visit time. You can pay via wallet once requested.
          </p>
        </div>
        <Link to="/services" className="admin-button admin-button-secondary">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to services
        </Link>
      </header>

      <section className="admin-users-panel dashboard-glass-card dashboard-enter max-w-2xl" style={{ '--enter-index': 1 }}>
        {selectedService && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)]/60 p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Selected · {selectedService.category}
              </p>
              <h3 className="font-[var(--font-display)] text-base font-bold text-[var(--text)]">
                {selectedService.name}
              </h3>
            </div>
            <strong className="text-base font-bold text-[var(--primary)]">
              {formatCurrency(selectedService.basePrice)}
            </strong>
          </div>
        )}

        <form className="admin-modal-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <label className="admin-form-field">
            <span>Service</span>
            <select
              disabled={loadingServices}
              {...register('serviceId', { required: 'Please select a service.' })}
            >
              <option value="">Select a service</option>
              {services.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.name} ({service.category}) — {formatCurrency(service.basePrice)}
                </option>
              ))}
            </select>
            {errors.serviceId && <small className="text-[var(--danger)]">{errors.serviceId.message}</small>}
          </label>

          <label className="admin-form-field">
            <span>Area / Neighborhood</span>
            <input
              type="text"
              list="sahulat-areas"
              placeholder="e.g. Gulberg, DHA, Model Town"
              {...register('area', { required: 'Area is required.' })}
            />
            <datalist id="sahulat-areas">
              {SUGGESTED_AREAS.map((area) => (
                <option key={area} value={area} />
              ))}
            </datalist>
            {errors.area && <small className="text-[var(--danger)]">{errors.area.message}</small>}
          </label>

          <label className="admin-form-field">
            <span>Full Address</span>
            <input
              type="text"
              placeholder="House / Flat #, Street, Landmark"
              {...register('address', {
                required: 'Address is required.',
                minLength: { value: 5, message: 'Please enter a complete address.' },
              })}
            />
            {errors.address && <small className="text-[var(--danger)]">{errors.address.message}</small>}
          </label>

          <label className="admin-form-field">
            <span>Preferred Date & Time</span>
            <input
              type="datetime-local"
              min={localDateTimeValue(new Date())}
              {...register('scheduledAt', {
                required: 'Please choose a date and time.',
                validate: validateScheduledDateTime,
              })}
            />
            {errors.scheduledAt && <small className="text-[var(--danger)]">{errors.scheduledAt.message}</small>}
          </label>

          <label className="admin-form-field">
            <span>Notes (optional)</span>
            <textarea
              rows={3}
              className="w-full rounded-[0.75rem] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface-raised)_72%,transparent)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)]"
              placeholder="Any symptoms, gate code, or tool requirements..."
              {...register('notes', { maxLength: { value: 500, message: 'Notes must be 500 characters or fewer.' } })}
            />
            {errors.notes && <small className="text-[var(--danger)]">{errors.notes.message}</small>}
          </label>

          {submitError && <p className="admin-feedback admin-feedback-error" role="alert">{submitError}</p>}

          <div className="admin-modal-actions">
            <Link to="/services" className="admin-button admin-button-secondary">
              Cancel
            </Link>
            <button type="submit" className="admin-button admin-button-primary" disabled={isSubmitting || loadingServices}>
              <CalendarCheck size={16} aria-hidden="true" />
              {isSubmitting ? 'Submitting…' : 'Confirm booking'}
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default BookingForm
