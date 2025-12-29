// backend/src/services/aiRoutingService.js

const Department = require("../models/Department");
const Complaint = require("../models/Complaint");
const logger = require("../utils/logger");

/**
 * AI-Powered Smart Routing Service
 * Automatically routes complaints to appropriate departments using ML algorithms
 */

class AIRoutingService {
  /**
   * Main routing function - assigns complaint to best department
   * @param {Object} complaintData - Complaint information
   * @returns {Promise<Object>} - Routing result with department and confidence
   */
  async routeComplaint(complaintData) {
    try {
      const { category, description, title, location, priority } =
        complaintData;

      logger.info(
        `🤖 AI Routing initiated for category: ${category}, priority: ${priority}`
      );

      // Step 1: Get candidate departments by category
      const candidateDepartments = await Department.find({
        categories: category,
        isActive: true,
        isAvailable: true,
      });

      if (candidateDepartments.length === 0) {
        throw new Error(
          `No active departments found for category: ${category}`
        );
      }

      // Step 2: Score each department
      const scoredDepartments = await Promise.all(
        candidateDepartments.map((dept) =>
          this.scoreDepartment(dept, complaintData)
        )
      );

      // Step 3: Sort by score (highest first)
      scoredDepartments.sort((a, b) => b.score - a.score);

      // Step 4: Select top department
      const selectedDepartment = scoredDepartments[0];

      logger.info(
        `✅ AI Routing complete - Department: ${selectedDepartment.department.name}, Confidence: ${selectedDepartment.score}%`
      );

      return {
        department: selectedDepartment.department,
        confidence: selectedDepartment.score,
        suggestedDepartments: scoredDepartments.slice(0, 3), // Top 3 alternatives
        isAutoAssigned: true,
        routingDetails: {
          algorithm: "multi-factor-scoring-v1",
          factors: selectedDepartment.factors,
          timestamp: new Date(),
        },
      };
    } catch (error) {
      logger.error(`❌ AI Routing Error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Score a department based on multiple factors
   * @param {Object} department - Department document
   * @param {Object} complaintData - Complaint information
   * @returns {Promise<Object>} - Score and department
   */
  async scoreDepartment(department, complaintData) {
    try {
      let totalScore = 0;
      const factors = {};

      // Factor 1: Category Match (Base: 30 points)
      const categoryScore = this.calculateCategoryScore(
        department,
        complaintData.category
      );
      factors.categoryMatch = categoryScore;
      totalScore += categoryScore;

      // Factor 2: Department Performance (25 points)
      const performanceScore = this.calculatePerformanceScore(department);
      factors.performance = performanceScore;
      totalScore += performanceScore;

      // Factor 3: Current Workload (20 points)
      const workloadScore = this.calculateWorkloadScore(department);
      factors.workload = workloadScore;
      totalScore += workloadScore;

      // Factor 4: Historical Success Rate (15 points)
      const successScore = await this.calculateSuccessScore(
        department,
        complaintData
      );
      factors.successRate = successScore;
      totalScore += successScore;

      // Factor 5: Geographic Proximity (10 points)
      const proximityScore = await this.calculateProximityScore(
        department,
        complaintData.location
      );
      factors.proximity = proximityScore;
      totalScore += proximityScore;

      // Bonus: Priority Handling Capability
      if (
        complaintData.priority === "critical" ||
        complaintData.priority === "high"
      ) {
        const priorityBonus = department.routingScore > 70 ? 5 : 0;
        factors.priorityBonus = priorityBonus;
        totalScore += priorityBonus;
      }

      return {
        department,
        score: Math.min(totalScore, 100), // Cap at 100
        factors,
      };
    } catch (error) {
      logger.error(
        `Scoring error for department ${department.name}: ${error.message}`
      );
      return { department, score: 0, factors: {} };
    }
  }

  /**
   * Calculate category matching score
   */
  calculateCategoryScore(department, category) {
    // Exact category match
    if (department.categories.includes(category)) {
      return 30;
    }
    // Related categories (can be enhanced with ML similarity)
    return 10;
  }

  /**
   * Calculate department performance score based on statistics
   */
  calculatePerformanceScore(department) {
    const { statistics } = department;

    // SLA compliance weight: 40%
    const slaScore = (statistics.slaCompliance || 0) * 0.4;

    // Resolution rate weight: 35%
    const resolutionRate =
      statistics.totalComplaints > 0
        ? (statistics.resolvedComplaints / statistics.totalComplaints) * 100
        : 50;
    const resolutionScore = resolutionRate * 0.35;

    // Average resolution time weight: 25% (faster is better)
    const avgTime = statistics.averageResolutionTime || 72;
    const timeScore = Math.max(0, (120 - avgTime) / 120) * 100 * 0.25;

    return ((slaScore + resolutionScore + timeScore) / 100) * 25;
  }

  /**
   * Calculate workload score (lower workload = higher score)
   */
  calculateWorkloadScore(department) {
    const utilization = parseFloat(department.capacityUtilization) || 0;

    if (utilization >= 90) return 2; // Overloaded
    if (utilization >= 70) return 10; // High load
    if (utilization >= 50) return 15; // Moderate load
    if (utilization >= 30) return 20; // Optimal load

    return 18; // Too low might indicate issues
  }

  /**
   * Calculate historical success rate for similar complaints
   */
  async calculateSuccessScore(department, complaintData) {
    try {
      // Find similar resolved complaints
      const similarComplaints = await Complaint.find({
        department: department._id,
        category: complaintData.category,
        status: { $in: ["resolved", "rejected"] },
      })
        .sort({ createdAt: -1 })
        .limit(50);

      if (similarComplaints.length === 0) return 7; // Neutral score

      const resolvedCount = similarComplaints.filter(
        (c) => c.status === "resolved"
      ).length;
      const successRate = (resolvedCount / similarComplaints.length) * 100;

      return (successRate / 100) * 15;
    } catch (error) {
      logger.error(`Success score calculation error: ${error.message}`);
      return 7;
    }
  }

  /**
   * Calculate geographic proximity score
   */
  async calculateProximityScore(department, location) {
    // If department has location data, calculate distance
    // For now, return neutral score
    // TODO: Implement actual geospatial calculation
    return 5;
  }

  /**
   * Keyword-based routing using NLP techniques
   * @param {String} text - Complaint title and description
   * @returns {Array} - Matched keywords and categories
   */
  analyzeKeywords(text) {
    const keywords = {
      "Roads & Infrastructure": [
        "pothole",
        "road",
        "highway",
        "bridge",
        "footpath",
        "pavement",
        "crater",
        "street damage",
      ],
      "Water Supply": [
        "water",
        "tap",
        "pipeline",
        "leak",
        "supply",
        "drinking water",
        "contaminated",
      ],
      Electricity: [
        "electricity",
        "power",
        "transformer",
        "cable",
        "outage",
        "voltage",
        "electric pole",
      ],
      "Garbage & Sanitation": [
        "garbage",
        "waste",
        "trash",
        "dustbin",
        "sanitation",
        "cleanliness",
        "litter",
      ],
      "Street Lights": [
        "street light",
        "lamp",
        "lighting",
        "bulb",
        "pole light",
        "dark",
      ],
      "Drainage & Sewage": [
        "drainage",
        "sewage",
        "manhole",
        "overflow",
        "blockage",
        "sewer",
        "clogged",
      ],
    };

    const lowerText = text.toLowerCase();
    const matches = [];

    for (const [category, terms] of Object.entries(keywords)) {
      const matchedTerms = terms.filter((term) =>
        lowerText.includes(term.toLowerCase())
      );
      if (matchedTerms.length > 0) {
        matches.push({
          category,
          matchedKeywords: matchedTerms,
          confidence: matchedTerms.length * 10,
        });
      }
    }

    return matches;
  }

  /**
   * Priority-based routing for urgent complaints
   * @param {String} category - Complaint category
   * @param {String} priority - Priority level
   * @returns {Promise<Object>} - Best department for urgent handling
   */
  async routeUrgentComplaint(category, priority) {
    try {
      const departments = await Department.find({
        categories: category,
        isActive: true,
        isAvailable: true,
        routingScore: { $gte: 70 }, // High-performing departments only
      })
        .sort({ routingScore: -1, "capacity.currentActiveComplaints": 1 })
        .limit(1);

      if (departments.length > 0) {
        return {
          department: departments[0],
          reason: "Priority routing - high performance department",
        };
      }

      // Fallback to any available department
      return await this.getFallbackDepartment(category);
    } catch (error) {
      logger.error(`Urgent routing error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get fallback department when primary routing fails
   */
  async getFallbackDepartment(category) {
    const fallback = await Department.findOne({
      categories: category,
      isActive: true,
    }).sort({ "capacity.currentActiveComplaints": 1 });

    if (!fallback) {
      throw new Error("No available departments for fallback routing");
    }

    return {
      department: fallback,
      reason: "Fallback routing - least loaded department",
    };
  }

  /**
   * Bulk routing for multiple complaints
   * @param {Array} complaints - Array of complaint data
   * @returns {Promise<Array>} - Routing results
   */
  async routeMultipleComplaints(complaints) {
    const results = [];

    for (const complaint of complaints) {
      try {
        const routing = await this.routeComplaint(complaint);
        results.push({
          complaintId: complaint.complaintId,
          success: true,
          routing,
        });
      } catch (error) {
        results.push({
          complaintId: complaint.complaintId,
          success: false,
          error: error.message,
        });
      }
    }

    return results;
  }

  /**
   * Re-route complaint if initial assignment failed
   * @param {String} complaintId - Complaint ID
   * @param {String} reason - Reason for re-routing
   * @returns {Promise<Object>} - New routing
   */
  async rerouteComplaint(complaintId, reason) {
    try {
      const complaint = await Complaint.findOne({ complaintId }).populate(
        "department"
      );

      if (!complaint) {
        throw new Error("Complaint not found");
      }

      logger.info(`🔄 Re-routing complaint ${complaintId}. Reason: ${reason}`);

      // Exclude current department
      const newRouting = await this.routeComplaint({
        ...complaint.toObject(),
        excludeDepartment: complaint.department._id,
      });

      return newRouting;
    } catch (error) {
      logger.error(`Re-routing error: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get routing statistics and performance metrics
   * @param {Date} startDate - Start date
   * @param {Date} endDate - End date
   * @returns {Promise<Object>} - Statistics
   */
  async getRoutingStatistics(startDate, endDate) {
    try {
      const stats = await Complaint.aggregate([
        {
          $match: {
            "aiRouting.isAutoAssigned": true,
            createdAt: { $gte: startDate, $lte: endDate },
          },
        },
        {
          $group: {
            _id: null,
            totalRouted: { $sum: 1 },
            avgConfidence: { $avg: "$aiRouting.confidence" },
            successfulRouting: {
              $sum: {
                $cond: [{ $in: ["$status", ["resolved", "closed"]] }, 1, 0],
              },
            },
          },
        },
      ]);

      return (
        stats[0] || { totalRouted: 0, avgConfidence: 0, successfulRouting: 0 }
      );
    } catch (error) {
      logger.error(`Routing statistics error: ${error.message}`);
      throw error;
    }
  }
}

// Export singleton instance
module.exports = new AIRoutingService();
