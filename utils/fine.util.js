/**
 * Fine Calculation Utility
 * Calculate overdue fines based on date differences
 * Fines start from due date by default (or configurable grace from issue date)
 * Fine per day: 1 Taka (from .env or default)
 */

const getFineStartDate = (dueDate, issueDate) => {
  const graceDays = parseInt(process.env.FINE_START_AFTER_DAYS || '0', 10);

  // Default policy: fine starts from due date (1 day overdue = 1 day fine).
  if (graceDays <= 0) {
    return new Date(dueDate);
  }

  if (issueDate) {
    const issue = new Date(issueDate);
    if (!Number.isNaN(issue.getTime())) {
      issue.setDate(issue.getDate() + graceDays);
      return issue;
    }
  }

  // Fallback for legacy records without issue date.
  return new Date(dueDate);
};

/**
 * Calculate fine amount based on overdue days
 * @param {Date} dueDate - Original due date
 * @param {Date} returnDate - Actual return date (or current date if not returned)
 * @param {Date} issueDate - Original issue date (used when grace is configured)
 * @returns {number} Fine amount
 */
const calculateFine = (dueDate, returnDate = new Date(), issueDate = null) => {
  const fineStartDate = getFineStartDate(dueDate, issueDate);
  const returned = new Date(returnDate);
  
  // If returned before fine-start date, no fine
  if (returned <= fineStartDate) {
    return 0;
  }
  
  // Calculate days late after fine-start date
  const diffTime = Math.abs(returned - fineStartDate);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  // Fine per day: 1 Taka (from environment variable or default)
  const finePerDay = parseFloat(process.env.FINE_PER_DAY) || 1;
  
  return diffDays * finePerDay;
};

/**
 * Get overdue status and fine for a borrowed book
 * @param {Date} dueDate - Due date
 * @param {Date|null} returnDate - Return date (null if not returned)
 * @param {Date|null} issueDate - Issue date (used when grace is configured)
 * @returns {Object} Status and fine information
 */
const getOverdueInfo = (dueDate, returnDate, issueDate = null) => {
  const now = new Date();
  const due = new Date(dueDate);
  const fineStartDate = getFineStartDate(dueDate, issueDate);
  
  // If already returned
  if (returnDate) {
    const returned = new Date(returnDate);
    const fine = calculateFine(dueDate, returnDate, issueDate);
    const daysOverdue = fine > 0 ? Math.ceil((returned - fineStartDate) / (1000 * 60 * 60 * 24)) : 0;
    return {
      isOverdue: fine > 0,
      daysLate: daysOverdue,
      daysOverdue: daysOverdue,
      dueDate: due,
      fineStartDate,
      fine: fine
    };
  }
  
  // If not yet returned and currently beyond fine-start date
  if (now > fineStartDate) {
    const daysLate = Math.ceil((now - fineStartDate) / (1000 * 60 * 60 * 24));
    return {
      isOverdue: true,
      daysLate: daysLate,
      daysOverdue: daysLate,
      dueDate: due,
      fineStartDate,
      fine: calculateFine(dueDate, now, issueDate),
      status: 'overdue'
    };
  }
  
  // Before fine-start date
  const daysUntilDue = Math.ceil((fineStartDate - now) / (1000 * 60 * 60 * 24));
  return {
    isOverdue: false,
    daysLate: 0,
    daysOverdue: 0,
    dueDate: due,
    fineStartDate,
    fine: 0,
    status: 'on_track',
    daysUntilDue: daysUntilDue
  };
};

module.exports = {
  calculateFine,
  getOverdueInfo
};
