/**
 * NutriPlan - Main Entry Point
 * 
 * This is the main entry point for the application.
 * Import your modules and initialize the app here.
 */

// src/js/main.js

import { AppState } from './state/appState.js';
import { MealDBAPI } from './api/mealdb.js';
import { UIComponents } from './ui/components.js';

class NutriPlanApp {
    constructor() {
        this.state = new AppState();
        this.api = new MealDBAPI();
        this.ui = new UIComponents();
        
        this.initializeApp();
    }

    async initializeApp() {
        try {
            // Initialize from URL
            this.state.initFromURL();
            
            // Set up event listeners
            this.setupEventListeners();
            
            // Load initial data based on current page
            await this.loadPageData();
            
            // Hide loading overlay
            setTimeout(() => {
                this.ui.hideLoading();
            }, 500);
            
        } catch (error) {
            console.error('Failed to initialize app:', error);
            this.ui.hideLoading();
            alert('Failed to load application. Please refresh the page.');
        }
    }

    setupEventListeners() {
        // Navigation links
        document.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const page = link.textContent.trim();
                this.handleNavigation(page);
            });
        });

        // Search input
        if (this.ui.elements.searchInput) {
            let searchTimeout;
            this.ui.elements.searchInput.addEventListener('input', (e) => {
                clearTimeout(searchTimeout);
                searchTimeout = setTimeout(() => {
                    this.handleSearch(e.target.value);
                }, 500);
            });
        }

        // Back to meals button (will be added dynamically)
        document.addEventListener('click', (e) => {
            if (e.target.closest('#back-to-meals-btn')) {
                this.showMealsPage();
            }
            
            if (e.target.closest('#log-meal-btn')) {
                const mealId = e.target.closest('#log-meal-btn').dataset.mealId;
                this.logMeal(mealId);
            }
            
            // Recipe card clicks
            if (e.target.closest('.recipe-card')) {
                const mealId = e.target.closest('.recipe-card').dataset.mealId;
                this.showMealDetails(mealId);
            }
            
            // Category card clicks
            if (e.target.closest('.category-card')) {
                const category = e.target.closest('.category-card').dataset.category;
                this.filterByCategory(category);
            }
            
            // Remove food log item
            if (e.target.closest('.remove-log-item')) {
                const id = parseInt(e.target.closest('.remove-log-item').dataset.id);
                this.removeFoodLogItem(id);
            }
            
            // Clear food log
            if (e.target.closest('#clear-foodlog')) {
                this.clearFoodLog();
            }
        });

        // Browser back/forward buttons
        window.addEventListener('popstate', () => {
            this.state.initFromURL();
            this.loadPageData();
        });
    }

    async loadPageData() {
        switch (this.state.currentPage) {
            case 'meals':
                await this.showMealsPage();
                break;
            case 'products':
                this.showProductsPage();
                break;
            case 'foodlog':
                this.showFoodLogPage();
                break;
        }
    }

    async showMealsPage() {
        this.ui.showSection('meals');
        this.state.setCurrentPage('meals');
        
        // Show loading
        this.ui.showLoadingSpinner(this.ui.elements.recipesGrid);
        this.ui.showLoadingSpinner(this.ui.elements.categoriesGrid);
        
        try {
            // Load categories
            const categories = await this.api.getCategories();
            this.ui.renderCategories(categories, this.ui.elements.categoriesGrid);
            
            // Load meals
            let meals;
            if (this.state.currentCategory) {
                meals = await this.api.getMealsByCategory(this.state.currentCategory);
            } else {
                meals = await this.api.getRandomMeals(25);
            }
            
            this.ui.renderRecipes(meals, this.ui.elements.recipesGrid);
            this.ui.updateRecipesCount(meals.length);
            
        } catch (error) {
            console.error('Error loading meals page:', error);
            this.ui.showEmptyState(this.ui.elements.recipesGrid, 'Failed to load recipes', 'Please try again later');
        }
    }

    async showMealDetails(mealId) {
        this.state.currentMealId = mealId;
        this.state.updateURL();
        
        this.ui.showLoadingSpinner(this.ui.elements.mealDetailsSection);
        
        try {
            const meal = await this.api.getMealById(mealId);
            if (meal) {
                this.ui.renderMealDetails(meal);
            } else {
                this.ui.showEmptyState(this.ui.elements.mealDetailsSection, 'Meal not found');
            }
        } catch (error) {
            console.error('Error loading meal details:', error);
            this.ui.showEmptyState(this.ui.elements.mealDetailsSection, 'Failed to load meal details');
        }
    }

    async handleSearch(query) {
        if (!query.trim()) {
            // If search is empty, show random meals
            this.state.currentCategory = null;
            await this.showMealsPage();
            return;
        }
        
        this.ui.showLoadingSpinner(this.ui.elements.recipesGrid);
        
        try {
            const meals = await this.api.searchMeals(query);
            this.ui.renderRecipes(meals, this.ui.elements.recipesGrid);
            this.ui.updateRecipesCount(meals.length);
        } catch (error) {
            console.error('Error searching:', error);
            this.ui.showEmptyState(this.ui.elements.recipesGrid, 'Search failed', 'Please try again');
        }
    }

    async filterByCategory(category) {
        this.state.currentCategory = category;
        this.state.updateURL();
        
        this.ui.showLoadingSpinner(this.ui.elements.recipesGrid);
        
        try {
            const meals = await this.api.getMealsByCategory(category);
            this.ui.renderRecipes(meals, this.ui.elements.recipesGrid);
            this.ui.updateRecipesCount(meals.length);
        } catch (error) {
            console.error('Error filtering by category:', error);
            this.ui.showEmptyState(this.ui.elements.recipesGrid, 'Failed to load category', 'Please try again');
        }
    }

    async logMeal(mealId) {
        try {
            const meal = await this.api.getMealById(mealId);
            if (!meal) {
                alert('Failed to load meal details');
                return;
            }
            
            const nutrition = this.api.estimateNutrition(meal);
            
            const logItem = {
                type: 'meal',
                mealId: meal.idMeal,
                name: meal.strMeal,
                ...nutrition,
                timestamp: new Date().toISOString()
            };
            
            this.state.addToFoodLog(logItem);
            
            // Show success message
            Swal.fire({
                icon: 'success',
                title: 'Meal Logged!',
                text: `${meal.strMeal} has been added to your food log`,
                timer: 2000,
                showConfirmButton: false
            });
            
            // Update food log if we're on that page
            if (this.state.currentPage === 'foodlog') {
                this.showFoodLogPage();
            }
            
        } catch (error) {
            console.error('Error logging meal:', error);
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Failed to log meal. Please try again.'
            });
        }
    }

    showFoodLogPage() {
        this.ui.showSection('foodlog');
        this.state.setCurrentPage('foodlog');
        
        // Update date
        const dateElement = document.getElementById('foodlog-date');
        if (dateElement) {
            const today = new Date();
            const options = { weekday: 'long', month: 'short', day: 'numeric' };
            dateElement.textContent = today.toLocaleDateString('en-US', options);
        }
        
        // Show/hide clear button
        const clearButton = document.getElementById('clear-foodlog');
        const todayLog = this.state.getTodayFoodLog();
        
        if (clearButton) {
            clearButton.style.display = todayLog.length > 0 ? 'block' : 'none';
        }
        
        // Render food log items
        this.ui.renderFoodLog(todayLog);
        
        // Update progress bars
        const totals = this.state.getTodayTotals();
        this.ui.updateProgressBars(totals, this.state.dailyGoals);
    }

    removeFoodLogItem(id) {
        const today = new Date().toISOString().split('T')[0];
        this.state.removeFromFoodLog(today, id);
        this.showFoodLogPage();
    }

    clearFoodLog() {
        Swal.fire({
            title: 'Clear Food Log?',
            text: 'This will remove all items logged today.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Yes, clear it!'
        }).then((result) => {
            if (result.isConfirmed) {
                const today = new Date().toISOString().split('T')[0];
                this.state.clearDayFoodLog(today);
                this.showFoodLogPage();
                
                Swal.fire(
                    'Cleared!',
                    'Your food log has been cleared.',
                    'success'
                );
            }
        });
    }

    showProductsPage() {
        this.ui.showSection('products');
        this.state.setCurrentPage('products');
        // Products functionality would go here
    }

    handleNavigation(page) {
        let targetPage;
        
        switch(page) {
            case 'Meals & Recipes':
                targetPage = 'meals';
                break;
            case 'Product Scanner':
                targetPage = 'products';
                break;
            case 'Food Log':
                targetPage = 'foodlog';
                break;
            default:
                targetPage = 'meals';
        }
        
        this.state.setCurrentPage(targetPage);
        this.loadPageData();
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.nutriPlanApp = new NutriPlanApp();
});
